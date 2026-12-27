import sys
import xml.etree.ElementTree as ET

report = ET.parse(sys.argv[1])
auth_cases = [
    case
    for suite in report.iter("testsuite")
    if suite.get("name", "").endswith("/login.api.test.ts")
    for case in suite.findall("testcase")
]
if len(auth_cases) != 9 or any(
    case.find(outcome) is not None
    for case in auth_cases
    for outcome in ("skipped", "failure", "error")
):
    sys.exit(f"Expected nine passing login.api.test.ts cases, found {len(auth_cases)} cases.")

print("JUnit confirms all nine real-backend auth cases passed.")
