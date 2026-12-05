"""Fill count cells in the backend-generated test workbook, preserving its IDs and version."""
import io
import json
import sys
import xml.etree.ElementTree as ET
import zipfile


def fill_workbook(source, counts):
    namespace = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    ET.register_namespace("", namespace)
    result = io.BytesIO()
    with zipfile.ZipFile(source) as workbook, zipfile.ZipFile(result, "w", zipfile.ZIP_DEFLATED) as output:
        for name in workbook.namelist():
            data = workbook.read(name)
            if name == "xl/worksheets/sheet2.xml":
                root = ET.fromstring(data)
                for row in root.findall(f".//{{{namespace}}}row")[1:]:
                    number = row.attrib["r"]
                    warehouse = row.find(f".//{{{namespace}}}t").text
                    for column in ("K", "L"):
                        previous = row.find(f"{{{namespace}}}c[@r='{column}{number}']")
                        if previous is not None:
                            row.remove(previous)
                    cell = ET.SubElement(row, f"{{{namespace}}}c", {"r": f"K{number}", "t": "n"})
                    ET.SubElement(cell, f"{{{namespace}}}v").text = str(counts[warehouse])
                    cell = ET.SubElement(row, f"{{{namespace}}}c", {"r": f"L{number}", "t": "inlineStr"})
                    ET.SubElement(ET.SubElement(cell, f"{{{namespace}}}is"), f"{{{namespace}}}t").text = "Fixture count"
                data = ET.tostring(root, encoding="utf-8", xml_declaration=True)
            output.writestr(name, data)
    return result.getvalue()


sys.stdout.buffer.write(fill_workbook(io.BytesIO(sys.stdin.buffer.read()), json.loads(sys.argv[1])))
