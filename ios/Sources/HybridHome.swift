import SwiftUI
import WebKit

enum WebOrigin {
 static func allows(_ url:URL?,base:URL)->Bool {
  guard let url,base.scheme=="https",url.scheme=="https" else{return false}
  return url.host?.lowercased()==base.host?.lowercased() && (url.port ?? 443)==(base.port ?? 443)
 }
}
@MainActor final class HybridState: ObservableObject {
 @Published var verifiedID:String?
 @Published var status=""
 @Published var loading=true
 @Published var reload=0
 private var revision=0
 private var verification:Task<Void,Never>?
 func clear(api:API,health:HealthSync) {
  revision+=1;verification?.cancel();verifiedID=nil;health.stop()
  api.session=nil;Vault.delete("session")
 }
 func accept(_ body:Any,api:API,health:HealthSync) {
  guard let message=body as? [String:Any] else{return}
  if message["session"] is NSNull {clear(api:api,health:health);status="请先在网页中登录";return}
  guard let raw=message["session"] as? [String:Any],
        let data=try? JSONSerialization.data(withJSONObject:raw),data.count<32768,
        let candidate=try? JSONDecoder().decode(AuthSession.self,from:data) else{return}
  if verifiedID != candidate.user.id {clear(api:api,health:health)}
  revision+=1;let ticket=revision;verification?.cancel()
  verification=Task {
   do {
    guard api.configured,let url=URL(string:api.base+"/auth/v1/user") else {throw TrackerError.message("请检查 Supabase 配置")}
    var request=URLRequest(url:url);request.timeoutInterval=20
    request.setValue(api.key,forHTTPHeaderField:"apikey")
    request.setValue("Bearer "+candidate.access_token,forHTTPHeaderField:"Authorization")
    let (reply,response)=try await URLSession.shared.data(for:request)
    guard (response as? HTTPURLResponse)?.statusCode==200,
          let user=try? JSONDecoder().decode(AuthUser.self,from:reply),user.id==candidate.user.id else {
     throw TrackerError.message("网页登录验证失败，请刷新或重新登录")
    }
    guard !Task.isCancelled,revision==ticket else{return}
    try api.accept(data);verifiedID=user.id;status=""
    await resume(api:api,health:health)
   }catch{
    guard !Task.isCancelled,revision==ticket else{return}
    clear(api:api,health:health);status="健康同步账号验证失败，请刷新网页或重新登录。"
   }
  }
 }
 func consentKey(_ uid:String)->String {"health.cloud-consent."+uid}
 func enabled(_ uid:String)->Bool {UserDefaults.standard.bool(forKey:consentKey(uid))}
 func resume(api:API,health:HealthSync) async {
  guard let uid=verifiedID,api.session?.user.id==uid,enabled(uid) else{return}
  health.observe(api:api);await health.sync(api:api)
 }
}

struct HybridHome:View {
 @EnvironmentObject var api:API
 @EnvironmentObject var health:HealthSync
 @Environment(\.scenePhase) private var phase
 @StateObject private var state=HybridState()
 @State private var sheet=false
 private var site:URL? {
  guard let text=Bundle.main.object(forInfoDictionaryKey:"WebAppURL") as? String,
        !text.contains("YOUR_"),let url=URL(string:text),url.scheme=="https",url.host != nil else{return nil}
  return url
 }
 var body:some View {
  NavigationStack {
   Group {
    if let site {
     TrackerWeb(site:site,state:state,api:api,health:health).id(state.reload)
    } else {ContentUnavailableView("请配置网页地址",systemImage:"network",description:Text("在本地 Config.xcconfig 中填写 WebAppURL 后重新编译。"))}
   }
   .overlay {if site != nil && state.loading {ProgressView("正在加载网页…").padding().background(.regularMaterial,in:RoundedRectangle(cornerRadius:12)).allowsHitTesting(false)}}
   .navigationTitle("Fitness Tracker").navigationBarTitleDisplayMode(.inline)
   .toolbar {
    ToolbarItem(placement:.topBarLeading){Button {state.clear(api:api,health:health);state.status="";state.reload+=1} label:{Image(systemName:"arrow.clockwise")}.accessibilityLabel("刷新网页")}
    ToolbarItem(placement:.topBarTrailing){Button("健康同步"){sheet=true}.disabled(state.verifiedID==nil)}
   }
   .safeAreaInset(edge:.bottom) {
    if !state.status.isEmpty {Text(state.status).font(.caption).padding(8).frame(maxWidth:.infinity).background(.regularMaterial)}
   }
   .sheet(isPresented:$sheet){HybridHealthPanel(state:state).environmentObject(api).environmentObject(health)}
   .onChange(of:state.verifiedID){_,value in if value==nil{sheet=false}}
   .onChange(of:phase){_,value in if value == .active {Task{await state.resume(api:api,health:health)}}}
  }
 }
}

struct HybridHealthPanel:View {
 @EnvironmentObject var api:API
 @EnvironmentObject var health:HealthSync
 @ObservedObject var state:HybridState
 @State private var message=""
 private var uid:String {state.verifiedID ?? ""}
 private var consent:Binding<Bool> {Binding(get:{state.enabled(uid)},set:{value in
  state.objectWillChange.send()
  UserDefaults.standard.set(value,forKey:state.consentKey(uid))
  if !value {health.stop()}
 })}
 var body:some View {
  NavigationStack {
   Form {
    Section("同步账号"){
     Text(api.session?.user.email ?? "已验证网页账号")
     Text("与网页当前登录账号一致。退出或切换网页账号会停止原账号同步。").font(.caption)
    }
    Section("Apple 健康"){
     Text("仅经同意，将可读取的能量、步数、运动、心率、体重和体脂上传至此账号。")
     Toggle("允许将健康数据同步到此账号",isOn:consent).disabled(health.busy)
     Button("授权并同步"){Task{
      do {try await health.authorize();await state.resume(api:api,health:health)}
      catch{message=error.localizedDescription}
     }}.disabled(!state.enabled(uid)||health.busy)
     Button("立即同步"){Task{await state.resume(api:api,health:health)}}.disabled(!state.enabled(uid)||health.busy)
     Text(health.status).font(.caption)
     if !message.isEmpty{Text(message).foregroundStyle(.red)}
    }
    Section {
     Text("同步选择按账号保存在本机；系统读取权限仍由 Apple 健康管理。缺失或拒绝读取不会被当作零。后台时机由 iOS 决定，不保证固定时间或强制退出后的自动同步。同步后点击网页刷新查看新数据。").font(.caption)
    }
   }.navigationTitle("健康同步").navigationBarTitleDisplayMode(.inline)
  }
 }
}

struct TrackerWeb:UIViewRepresentable {
 let site:URL
 @ObservedObject var state:HybridState
 let api:API
 let health:HealthSync
 func makeCoordinator()->Coordinator {Coordinator(self)}
 func makeUIView(context:Context)->WKWebView {
  let config=WKWebViewConfiguration()
  config.websiteDataStore = .default()
  config.userContentController.add(context.coordinator,name:"fitnessSession")
  config.userContentController.add(context.coordinator,name:"fitnessExport")
  let web=WKWebView(frame:.zero,configuration:config)
  web.navigationDelegate=context.coordinator;web.uiDelegate=context.coordinator
  web.allowsBackForwardNavigationGestures=true
  context.coordinator.web=web
  web.load(URLRequest(url:site,cachePolicy:.reloadRevalidatingCacheData))
  return web
 }
 func updateUIView(_ view:WKWebView,context:Context){}
 static func dismantleUIView(_ view:WKWebView,coordinator:Coordinator) {
  view.configuration.userContentController.removeScriptMessageHandler(forName:"fitnessSession")
  view.configuration.userContentController.removeScriptMessageHandler(forName:"fitnessExport")
  view.navigationDelegate=nil;view.uiDelegate=nil;view.stopLoading()
 }
 @MainActor final class Coordinator:NSObject,WKNavigationDelegate,WKScriptMessageHandler,WKUIDelegate {
  let parent:TrackerWeb
  weak var web:WKWebView?
  init(_ parent:TrackerWeb){self.parent=parent}
  func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage) {
   guard ["fitnessSession","fitnessExport"].contains(message.name),message.frameInfo.isMainFrame,
         WebOrigin.allows(message.frameInfo.request.url,base:parent.site),
         WebOrigin.allows(web?.url,base:parent.site) else{return}
   if message.name=="fitnessExport" {
    guard parent.state.verifiedID != nil,let json=message.body as? String,
          let data=json.data(using:.utf8),data.count<=10_000_000,
          (try? JSONSerialization.jsonObject(with:data)) != nil,let presenter=presenter() else{return}
    do {
     let directory=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString,isDirectory:true)
     try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:true)
     let file=directory.appendingPathComponent("fitness-data.json")
     try data.write(to:file,options:[.atomic,.completeFileProtection])
     let share=UIActivityViewController(activityItems:[file],applicationActivities:nil)
     share.completionWithItemsHandler={_,_,_,_ in try? FileManager.default.removeItem(at:directory)}
     share.popoverPresentationController?.sourceView=presenter.view
     share.popoverPresentationController?.sourceRect=CGRect(x:presenter.view.bounds.midX,y:presenter.view.bounds.midY,width:1,height:1)
     presenter.present(share,animated:true)
    }catch{parent.state.status="导出失败，请稍后重试。"}
   }else{parent.state.accept(message.body,api:parent.api,health:parent.health)}
  }
  func webView(_ webView:WKWebView,didStartProvisionalNavigation navigation:WKNavigation!){
   parent.state.clear(api:parent.api,health:parent.health);parent.state.loading=true
  }
  func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
   parent.state.loading=false
   webView.evaluateJavaScript("window.dispatchEvent(new Event('fitness-native-ready'))",completionHandler:nil)
  }
  func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){
   parent.state.loading=false;parent.state.status="网页加载失败，请检查网络并点击左上角刷新。"
  }
  func webView(_ webView:WKWebView,didFail navigation:WKNavigation!,withError error:Error){
   parent.state.loading=false;parent.state.status="网页连接中断，请点击左上角刷新。"
  }
  func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
   guard let url=action.request.url else{decisionHandler(.cancel);return}
   if WebOrigin.allows(url,base:parent.site){
    if action.targetFrame==nil {webView.load(action.request);decisionHandler(.cancel)}else{decisionHandler(.allow)}
   }else{
    if action.targetFrame?.isMainFrame != false,["https","mailto","tel"].contains(url.scheme ?? ""){UIApplication.shared.open(url)}
    decisionHandler(.cancel)
   }
  }
  private func presenter()->UIViewController? {
   guard var current=web?.window?.rootViewController else{return nil}
   while let presented=current.presentedViewController{current=presented}
   return current
  }
  func webView(_ webView:WKWebView,runJavaScriptAlertPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping()->Void){
   guard WebOrigin.allows(frame.request.url,base:parent.site),let presenter=presenter() else{completionHandler();return}
   let alert=UIAlertController(title:"Fitness Tracker",message:message,preferredStyle:.alert)
   alert.addAction(UIAlertAction(title:"确定",style:.default){_ in completionHandler()});presenter.present(alert,animated:true)
  }
  func webView(_ webView:WKWebView,runJavaScriptConfirmPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(Bool)->Void){
   guard WebOrigin.allows(frame.request.url,base:parent.site),let presenter=presenter() else{completionHandler(false);return}
   let alert=UIAlertController(title:"Fitness Tracker",message:message,preferredStyle:.alert)
   alert.addAction(UIAlertAction(title:"取消",style:.cancel){_ in completionHandler(false)})
   alert.addAction(UIAlertAction(title:"确认",style:.destructive){_ in completionHandler(true)});presenter.present(alert,animated:true)
  }
  func webView(_ webView:WKWebView,runJavaScriptTextInputPanelWithPrompt prompt:String,defaultText:String?,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(String?)->Void){
   guard WebOrigin.allows(frame.request.url,base:parent.site),let presenter=presenter() else{completionHandler(nil);return}
   let alert=UIAlertController(title:"Fitness Tracker",message:prompt,preferredStyle:.alert)
   alert.addTextField{$0.text=defaultText}
   alert.addAction(UIAlertAction(title:"取消",style:.cancel){_ in completionHandler(nil)})
   alert.addAction(UIAlertAction(title:"确认",style:.default){_ in completionHandler(alert.textFields?.first?.text)});presenter.present(alert,animated:true)
  }
 }
}
