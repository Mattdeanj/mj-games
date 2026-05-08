from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
ARTIFACTS = ROOT / "artifacts"
OUTPUT = ARTIFACTS / "Naval Operations Manual.docx"

NAVY = RGBColor(19, 44, 82)
GOLD = RGBColor(184, 144, 63)
SEA = RGBColor(44, 91, 157)
SLATE = RGBColor(85, 92, 104)
LIGHT = RGBColor(242, 244, 247)


def shade_cell(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell_padding(cell, top=90, bottom=90, start=110, end=110):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for side, value in (("top", top), ("bottom", bottom), ("start", start), ("end", end)):
        elem = tc_mar.find(qn(f"w:{side}"))
        if elem is None:
            elem = OxmlElement(f"w:{side}")
            tc_mar.append(elem)
        elem.set(qn("w:w"), str(value))
        elem.set(qn("w:type"), "dxa")


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def add_page_number(paragraph):
    run = paragraph.add_run()
    fld_char_begin = OxmlElement("w:fldChar")
    fld_char_begin.set(qn("w:fldCharType"), "begin")
    instr_text = OxmlElement("w:instrText")
    instr_text.set(qn("xml:space"), "preserve")
    instr_text.text = " PAGE "
    fld_char_end = OxmlElement("w:fldChar")
    fld_char_end.set(qn("w:fldCharType"), "end")
    run._r.append(fld_char_begin)
    run._r.append(instr_text)
    run._r.append(fld_char_end)


def make_styles(doc):
    styles = doc.styles

    normal = styles["Normal"]
    normal.font.name = "Aptos"
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = SLATE

    for name, size, color in (
        ("Title", 28, NAVY),
        ("Heading 1", 17, NAVY),
        ("Heading 2", 13, SEA),
        ("Heading 3", 11.5, NAVY),
    ):
        style = styles[name]
        style.font.name = "Aptos"
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = color


def add_cover(doc):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("Naval Operations Manual")
    run.font.name = "Aptos Display"
    run.font.size = Pt(28)
    run.font.bold = True
    run.font.color.rgb = NAVY

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("Official Rules and Reference Guide for Naval Warfare")
    run.font.size = Pt(13)
    run.font.italic = True
    run.font.color.rgb = GOLD

    doc.add_paragraph("")

    intro = doc.add_paragraph()
    intro.alignment = WD_ALIGN_PARAGRAPH.CENTER
    intro.add_run(
        "Command carriers, escorts, submarines, aircraft, infantry, and special weapons in a "
        "fast-moving naval strategy game of convoy control, island pressure, and objective play."
    )

    for _ in range(5):
        doc.add_paragraph("")

    note = doc.add_paragraph()
    note.alignment = WD_ALIGN_PARAGRAPH.CENTER
    note_run = note.add_run(
        "This manual is written for the current local build and is intended to read like a tabletop rulebook."
    )
    note_run.font.color.rgb = SLATE
    note_run.font.size = Pt(10)

    doc.add_page_break()


def add_callout(doc, title, body):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = table.cell(0, 0)
    shade_cell(cell, "EEF3F9")
    set_cell_padding(cell, 120, 120, 160, 160)
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    r = p.add_run(f"{title}: ")
    r.font.bold = True
    r.font.color.rgb = NAVY
    p.add_run(body)
    doc.add_paragraph("")


def add_bullets(doc, items):
    for item in items:
        doc.add_paragraph(item, style="List Bullet")


def add_numbered(doc, items):
    for item in items:
        doc.add_paragraph(item, style="List Number")


def add_table(doc, headers, rows, widths=None):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    hdr = table.rows[0]
    set_repeat_table_header(hdr)
    for i, header in enumerate(headers):
        cell = hdr.cells[i]
        cell.text = header
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        shade_cell(cell, "132C52")
        set_cell_padding(cell, 90, 90, 120, 120)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        for run in p.runs:
            run.font.bold = True
            run.font.color.rgb = RGBColor(255, 255, 255)
            run.font.size = Pt(9.5)
    for row in rows:
        tr = table.add_row()
        for i, value in enumerate(row):
            cell = tr.cells[i]
            cell.text = value
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            set_cell_padding(cell)
            if len(table.rows) % 2 == 0:
                shade_cell(cell, "F7F9FC")
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if i == 0 else WD_ALIGN_PARAGRAPH.CENTER
            for run in p.runs:
                run.font.size = Pt(9.5)
                if i == 0:
                    run.font.bold = True
                    run.font.color.rgb = NAVY
                else:
                    run.font.color.rgb = SLATE
    if widths:
        for row in table.rows:
            for idx, width in enumerate(widths):
                row.cells[idx].width = Inches(width)
    doc.add_paragraph("")
    return table


def build_manual():
    ARTIFACTS.mkdir(parents=True, exist_ok=True)

    doc = Document()
    make_styles(doc)

    section = doc.sections[0]
    section.page_width = Inches(8.5)
    section.page_height = Inches(11)
    section.top_margin = Inches(0.65)
    section.bottom_margin = Inches(0.65)
    section.left_margin = Inches(0.7)
    section.right_margin = Inches(0.7)

    footer_p = section.footer.paragraphs[0]
    footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer_run = footer_p.add_run("Naval Operations Manual")
    footer_run.font.size = Pt(9)
    footer_run.font.color.rgb = SLATE
    footer_p.add_run("  |  ")
    add_page_number(footer_p)

    add_cover(doc)

    doc.add_heading("1. What This Game Is", level=1)
    doc.add_paragraph(
        "Naval Warfare is a two-sided strategy game about carriers, escorts, submarines, aviation, "
        "infantry, and island control. Each player commands a fleet from a shipyard, launches units "
        "across a square grid, and tries to win either by destroying key enemy assets or by completing "
        "the current objective mode."
    )
    add_callout(
        doc,
        "The Heart of the Game",
        "Every turn asks the same question: do you press forward for position and objectives, or stay "
        "grouped up so your escorts, carriers, and support ships can protect each other?"
    )

    doc.add_heading("2. Setup", level=1)
    doc.add_paragraph("Use the following setup unless the chosen map or lobby options say otherwise.")
    add_numbered(
        doc,
        [
            "Choose a map and a win condition.",
            "Place each player’s shipyard on its marked starting tile.",
            "Give each player the standard starting fleet in their shipyard: 1 Destroyer, 1 Ford-class Aircraft Carrier, and 1 Amphibious Assault Ship.",
            "Load the starting aircraft and infantry: 3 F/A-18 Super Hornets on the carrier, 1 MH-60R Seahawk on the amphibious ship, and 3 Marine Squads on the amphibious ship.",
            "Give each player their starting bank. Standard games begin at 2 materials. Some maps let you choose higher starting materials in the lobby.",
            "Set the starting player and begin the first Action Phase."
        ],
    )
    add_callout(
        doc,
        "Shipyard Capacity",
        "A shipyard follows the normal three-ship stacking rule. If three ships are already in the shipyard, "
        "you cannot build another ship there until one leaves. Aircraft may still overstack."
    )

    doc.add_heading("3. Winning the Game", level=1)
    add_table(
        doc,
        ["Mode", "How You Win"],
        [
            ("Carrier Elimination", "Destroy the enemy Ford-class Aircraft Carrier."),
            ("Capture the Flag", "Steal the enemy flag with an eligible ship and carry it back to your shipyard."),
            ("King of the Hill", "Control the Hill and score 1 point at the start of your turn. First to 5 points wins."),
            ("Smear the Engineer", "Carry the neutral engineer flag on a ship and score 1 point at the start of your turn. First to 5 points wins."),
            ("Pirate Killer", "Destroy neutral pirate ships for points. First to 10 points wins."),
        ],
        widths=[2.1, 5.2],
    )
    add_bullets(
        doc,
        [
            "Flags and the engineer objective must be carried by a ship that is the only ship on its tile.",
            "Aircraft cannot carry flags or the engineer objective.",
            "If the carrying unit is destroyed, the objective is dropped."
        ],
    )

    doc.add_heading("4. Turn Sequence", level=1)
    add_numbered(
        doc,
        [
            "Start of Turn: score objective points, drift Arctic icebergs, resolve Pirate Killer spawns and pirate actions, auto-load loose Marines or SEAL Teams if valid transports are present, and collect the shipyard’s 1 material income.",
            "Island Income: each owned island with a Harbor adds its island value to that island’s stored resources.",
            "Action Phase: move, attack, launch aircraft, fire special weapons, place mines, capture islands, or use unit-specific actions.",
            "Build Phase: spend materials to repair, build units, build structures, or load special equipment.",
            "End Turn: pass play to the other side and begin their start-of-turn effects."
        ],
    )

    doc.add_heading("5. General Rules", level=1)
    add_bullets(
        doc,
        [
            "The board uses letter-number coordinates such as F5 or J10.",
            "Most tiles can hold up to 3 units. Aircraft may overstack beyond that limit in some situations, especially on launch and recovery.",
            "Convoys move at the speed of the slowest member.",
            "Normal attacks hit on a roll of 0.5 or higher.",
            "If the attacker is exactly 1 tile away, the attack gains an adjacent accuracy advantage and hits on 0.4 or higher.",
            "Counterattacks are weaker and only hit on 0.7 or higher unless a Frigate is improving the counterattack on that tile.",
            "Mines, torpedoes, Tomahawks, and some special captures bypass normal attack dice.",
            "A Destroyer on a tile absorbs incoming damage first for friendly units there unless a special rule says otherwise."
        ],
    )
    add_callout(
        doc,
        "Counterattack Reminder",
        "Some units cannot be counterattacked at all. The F-35C Lightning II, Northrop B-2 Spirit, "
        "SEAL Team, torpedoes, and Tomahawk strikes all avoid return fire."
    )

    doc.add_heading("6. Islands, Harbors, Towers, and Resources", level=1)
    add_bullets(
        doc,
        [
            "Only Amphibious Assault Ships capture islands under the standard rules.",
            "A captured island receives a Harbor and begins generating stored resources each turn based on its printed island value.",
            "Stored resources are not added straight to your bank. A ship must visit the island and then deliver those resources to your shipyard.",
            "A Tower protects the Harbor on its island. The Tower must be dealt with before the Harbor can be safely attacked directly.",
            "Harbors and Towers show their HP on the map and can be repaired during the Build Phase.",
            "On Arctic Passage, most frozen floes cannot hold Harbors or Towers."
        ],
    )

    doc.add_heading("7. Unit Reference", level=1)
    add_table(
        doc,
        ["Unit", "Move", "HP", "Range", "Attack", "Cost"],
        [
            ("Ford-class Aircraft Carrier", "2", "5", "3", "1", "15"),
            ("Destroyer", "4", "2", "3", "1", "4"),
            ("Frigate", "4", "1", "1 (+1 aura to itself)", "1", "3"),
            ("Submarine", "3", "2", "5", "1", "6"),
            ("Amphibious Assault Ship", "3", "3", "1 water / 1 land", "1 water / 4 land", "10"),
            ("F/A-18 Super Hornet", "7", "1", "1", "1", "2"),
            ("F-35C Lightning II", "7", "1", "2", "1", "4"),
            ("MH-60R Seahawk", "6", "1", "1", "2", "3"),
            ("Northrop B-2 Spirit", "6", "1", "1", "2", "5"),
            ("Marine Squad", "1", "1", "1", "1", "1"),
            ("SEAL Team", "2", "1", "1", "2", "7"),
            ("Harbor", "—", "2", "—", "—", "2"),
            ("Tower", "—", "2", "4", "1", "3"),
            ("Admiral", "—", "—", "—", "—", "9"),
        ],
        widths=[2.5, 0.7, 0.6, 1.1, 1.1, 0.7],
    )

    unit_rules = [
        (
            "Ford-class Aircraft Carrier",
            [
                "Carries aircraft and serves as the main launch platform for your fighter wing.",
                "Starts with 3 F/A-18 Super Hornets already aboard.",
                "Can carry helicopters as aircraft and one infantry passenger.",
                "May load an Admiral at the shipyard."
            ],
        ),
        (
            "Destroyer",
            [
                "Your main escort ship.",
                "Absorbs incoming damage first for friendly units on its tile.",
                "Can carry one infantry passenger and land one helicopter.",
                "Can load torpedoes, Tomahawks, and mines."
            ],
        ),
        (
            "Frigate",
            [
                "A support ship with a powerful same-tile aura.",
                "Friendly units on its tile gain +1 attack range.",
                "Friendly units on its tile counterattack much more accurately while the Frigate survives there.",
                "Can carry infantry and load all three special naval weapons."
            ],
        ),
        (
            "Submarine",
            [
                "Only adjacent enemies can normally target it.",
                "Cannot attack aircraft.",
                "Can carry one infantry passenger.",
                "Can load torpedoes, Tomahawks, and mines."
            ],
        ),
        (
            "Amphibious Assault Ship",
            [
                "The standard island-capturing ship.",
                "Hits land much harder than water.",
                "Carries up to 2 helicopters, 1 SEAL Team, and 3 Marine Squads."
            ],
        ),
        (
            "F/A-18 Super Hornet",
            [
                "Can split movement around an attack.",
                "Must remain within aircraft support range of a carrier or shipyard."
            ],
        ),
        (
            "F-35C Lightning II",
            [
                "Can split movement around an attack.",
                "Must remain within aircraft support range of a carrier or shipyard.",
                "Only adjacent enemies can target it.",
                "Cannot be counterattacked."
            ],
        ),
        (
            "MH-60R Seahawk",
            [
                "Can split movement around an attack.",
                "Uses carrier, destroyer, or amphibious support radius.",
                "Can land on those ships.",
                "Can ferry infantry."
            ],
        ),
        (
            "Northrop B-2 Spirit",
            [
                "Long-range stealth strike aircraft.",
                "Ignores the normal 4-tile aircraft support limit.",
                "Only adjacent enemies can target it.",
                "Cannot attack aircraft and cannot be counterattacked."
            ],
        ),
        (
            "Marine Squad",
            [
                "Fights on land and can ride transports.",
                "Can attack while embarked.",
                "Cannot move by itself while stranded in water.",
                "Diagonal island-to-island hops only cost 1 movement."
            ],
        ),
        (
            "SEAL Team",
            [
                "Can move on both water and land even while untransported.",
                "Can attack while embarked.",
                "Only adjacent enemies can target it.",
                "Cannot be counterattacked.",
                "Can use special takeover actions against enemy destroyers, amphibious assault ships, harbors, towers, and other eligible targets."
            ],
        ),
        (
            "Harbor and Tower",
            [
                "The Harbor controls an island and enables its income.",
                "The Tower acts as the island’s defensive gun and screen.",
                "A Tower must be dealt with before the Harbor behind it is safely exposed."
            ],
        ),
    ]
    for title, bullets in unit_rules:
        doc.add_heading(title, level=2)
        add_bullets(doc, bullets)

    doc.add_heading("8. Special Weapons and Flagship Rules", level=1)
    add_table(
        doc,
        ["Item", "Cost", "Rules"],
        [
            ("Torpedo", "2", "Loaded at a shipyard onto a Destroyer, Frigate, or Submarine. Range 2 in a straight orthogonal water line. Blocked by ships in the path. Deals 2 automatic damage. Can hit submarines at full range. Cannot hit aircraft, infantry, or land targets. Never triggers counterattack."),
            ("Tomahawk Missile", "5", "Loaded at a shipyard onto a Destroyer, Frigate, or Submarine. Range 5 across land or water. Deals 2 automatic damage. Can hit ships and land structures. Cannot hit aircraft, submarines, or infantry. Never triggers counterattack."),
            ("Mine", "3", "Loaded at a shipyard onto a Destroyer, Frigate, or Submarine. Placed in an adjacent water tile. Detonates when a non-submarine ship enters the tile, dealing 3 automatic damage and then disappearing. Aircraft and submarines ignore it."),
            ("Admiral", "9", "Loaded onto a Ford-class Aircraft Carrier at the shipyard. Gives the carrier +1 movement, increases aircraft support range from 4 to 6, and grants +1 attack to ships moving in convoy with that carrier."),
            ("Flag Bridge", "—", "Appears when an Admiral is aboard a carrier. Has 1 HP, can only be targeted from adjacent range, and is screened by destroyer interception on the same tile. If the Flag Bridge or the carrier is destroyed, the Admiral is lost."),
        ],
        widths=[1.4, 0.6, 5.4],
    )
    add_callout(
        doc,
        "Weapon Carriers",
        "Loaded torpedoes, Tomahawks, mines, and Admirals are shown on the map and in unit selectors. "
        "If the carrying ship is destroyed, the loaded item is destroyed with it."
    )

    doc.add_heading("9. Objective and Map Notes", level=1)
    add_table(
        doc,
        ["Map", "How It Plays"],
        [
            ("Island Chain", "Randomized island layout with density options for scarce, normal, or dense island games."),
            ("Arctic Passage", "Frozen floes, drifting icebergs, and tight movement. Starting materials can be selected in the lobby."),
            ("The Strait", "Two small water reservoirs near the shipyards linked by a narrow water lane, with land covering the rest of the board."),
            ("World Map Draft", "A territory-style world board inspired by classic conquest maps."),
            ("Open Ocean Combat", "No normal islands, but shipyards still operate. Starting materials can be selected in the lobby."),
        ],
        widths=[1.7, 5.7],
    )

    doc.add_heading("10. Quick Play Reminders", level=1)
    add_bullets(
        doc,
        [
            "If you want island economy, protect your Amphibious Assault Ship.",
            "If you want your carrier alive, keep a Destroyer on it.",
            "Frigates turn a shared tile into a dangerous firing position.",
            "Submarines and stealth units force the enemy to close distance before they can target them.",
            "Mines punish narrow lanes; torpedoes punish straight water approaches; Tomahawks punish exposed structures and ships at long range.",
            "Objectives win games. A strong fleet that ignores the scenario can still lose."
        ],
    )

    doc.add_heading("11. Glossary", level=1)
    glossary = [
        ("Bank", "The materials you can spend during the Build Phase."),
        ("Stored Resources", "Island income sitting on islands until a ship picks it up and delivers it home."),
        ("Convoy", "A group of friendly units that move together at the speed of the slowest member."),
        ("Support Radius", "How far aircraft may safely operate from a carrier, destroyer, amphibious ship, or shipyard, depending on aircraft type."),
        ("Intercept", "When a Destroyer takes incoming damage meant for another friendly unit on the same tile."),
        ("Adjacent", "One tile away orthogonally or diagonally unless a specific weapon says straight line only."),
    ]
    for term, text in glossary:
        p = doc.add_paragraph()
        r = p.add_run(f"{term}: ")
        r.font.bold = True
        r.font.color.rgb = NAVY
        p.add_run(text)

    doc.add_paragraph("")
    end = doc.add_paragraph()
    end.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = end.add_run("Good hunting, Admiral.")
    r.font.bold = True
    r.font.color.rgb = GOLD
    r.font.size = Pt(12)

    doc.save(OUTPUT)
    return OUTPUT


if __name__ == "__main__":
    path = build_manual()
    print(path)
