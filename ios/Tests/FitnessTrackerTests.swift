import XCTest
@testable import FitnessTracker
final class FitnessTrackerTests: XCTestCase {
 func testWebOriginRejectsUntrustedFramesAndPorts() throws {
  let base=try XCTUnwrap(URL(string:"https://fitness.example.invalid"))
  XCTAssertTrue(WebOrigin.allows(URL(string:"https://fitness.example.invalid/path?x=1"),base:base))
  XCTAssertFalse(WebOrigin.allows(URL(string:"http://fitness.example.invalid"),base:base))
  XCTAssertFalse(WebOrigin.allows(URL(string:"https://fitness.example.invalid.attacker.invalid"),base:base))
  XCTAssertFalse(WebOrigin.allows(URL(string:"https://fitness.example.invalid:444"),base:base))
  XCTAssertFalse(WebOrigin.allows(URL(string:"file:///etc/passwd"),base:base))
  XCTAssertFalse(WebOrigin.allows(nil,base:base))
 }

 func testMissingEnergyIsUnknown() {
  XCTAssertNil(EnergyTotal(intake:1800,active:nil,resting:1600).deficit)
 }
 func testEnergyIncludesActiveOnlyOnce() {
  XCTAssertEqual(EnergyTotal(intake:1800,active:600,resting:1600).deficit,400)
 }
 func testLocalDayBoundary() throws {
  let date=try XCTUnwrap(ISO8601DateFormatter().date(from:"2026-01-01T18:00:00Z"))
  XCTAssertEqual(HealthDates.day(date,timezone:try XCTUnwrap(TimeZone(identifier:"Asia/Shanghai"))),"2026-01-02")
 }

}
