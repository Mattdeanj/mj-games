# Rock-stage proposal (for the owner to approve)

The printed trail list marks rock in dark grey, which photos can't tell apart from black (plain).
So today every unmarked stage plays as **plain**. This is a proposal, based on what each real
trail is known for, of which of those stages should be **rock**. **Nothing has been changed in
the game.** Approve it, edit it, or tell me to use your original list if you find it.

Key: S sand, W water, N snow, M mud, R rock, P plain. Only unmarked stages change; your coloured
stages stay as they are.

## Proposed

| Trail | State | Now | Proposed | Why |
|---|---|---|---|---|
| Switchback to "Who's Your Daddy" | AL | P P P | **R** P **R** | Stony Lonesome's Switchback: steep, ledgy climbs above Dorsey Creek |
| Uphill Both Ways | AL | P P P | P **R** **R** | Steep rocky hill climb (same park) |
| Backway to Crown King | AZ | S S P P | S S **R** P | Rocky climb up into the Bradshaw Mountains |
| Fun Run | AR | P P P | P **R** P | Ozark park trail, one rocky section |
| Dusy Ershim | CA | P S P S P | **R** S **R** S **R** | Sierra granite slabs and ledges |
| Gold Mountain | CA | S P S | S **R** S | Big Bear granite boulders between sandy stretches |
| Holcomb Creek | CA | P S P P | **R** S P **R** | Known for its rock gardens and the "Big Bear" granite |
| The Rubicon Trail | CA | P W P S N | **R** W **R** S N | Granite: Little Sluice, Big Sluice, Cadillac Hill |
| Black Bear Pass | CO | N N P | N N **R** | Shelf road and the tight rocky switchbacks above Telluride |
| Holy Cross | CO | N P N N P | N **R** N N **R** | "French Creek" and "Wall Street" rock obstacles |
| Tread Lightly 4WD Way | FL | P P | P P | Florida: sand/flat, nothing rocky; keep plain |
| Beasley Knob | GA | P P | **R** P | North Georgia mountain trail, rocky climbs |
| Badlands Adventure Trail | IN | P P P | P **R** P | Old quarry with a rock quarry crawl area |
| Rattlesnake Alley | KS | P P | **R** P | Rocky Kansas park trail |
| Turkey Bay | KY | S P P | S P **R** | Land Between the Lakes: clay, gravel and rocky hills |
| Wolf Den Run | MD | P | **R** | Rocky Appalachian state OHV area |
| Holly Oaks ORV Park | MI | P | P | Sand and dirt; keep plain |
| Mesabi Mountain ORV Trail | MN | P S S | **R** S S | Iron Range mine pits: rock walls and tailings |
| Guard Rail | MO | P S P | **R** S P | Ozark rock ledges |
| Pee Wee's Crossing | MO | W P P | W P **R** | Creek crossing then rocky exit |
| Black Tail Wild Bill Trail | MT | P N N P | **R** N N P | Mountain trail, rocky lower section |
| Rocky Gap | NV | P P P | **R** P **R** | Red Rock Canyon road known for rock ledges (the name says it) |
| Jericho Mountain 4x4 Trail | NH | W P P N | W **R** P N | Granite ledges in the White Mountains |
| Dickey Bell Trail | NC | P P P | P **R** P | Uwharrie: rocky, rutted climbs |
| Firebreak | OR | W N P P | W N **R** P | Tillamook Forest rock gardens |
| Crawl Daddy | PA | P P P | **R** **R** P | Rausch Creek rock crawling |
| Barney Rubble | PA | W S P S | W S **R** S | Rubble = rocks |
| Gulches ORV Park | SC | M M | M M | Already mud |
| Panther Rock Trail | TN | P P | **R** P | Rocky Tennessee trail |
| Trail #26 | TN | P P P | P **R** P | Windrock Park: rocky mountain climbs |
| Black Gap 4x4 Trail | TX | S P S | S **R** S | Big Bend's rough, rocky "Black Gap" road |
| Hidden Falls Adventure Park | TX | P P P P | **R** P **R** P | Texas Hill Country rock ledges and the falls |
| Fins and Things | UT | S P P | S **R** **R** | Sandstone fins (slickrock) |
| Hell's Revenge | UT | P P S P P | **R** **R** S **R** P | Slickrock fins and ledges: Hell's Gate, the Escalator |
| Poison Spider | UT | P S S P | **R** S S **R** | Slickrock ledges and the "V-notch", with sand hills between |
| Pritchett Canyon | UT | P S P S P | **R** S **R** S **R** | Moab's hardest: big ledges and boulders in a canyon |
| Top of the World | UT | P P S P | **R** **R** S P | Rocky ledges up to the overlook |
| Peters Mill Run | VA | P P | P **R** | George Washington National Forest, rocky sections |
| Bearwallow | WV | P | **R** | Hatfield-McCoy-style rocky climb |
| Rock Crawler | WI | P P P | **R** **R** **R** | The name |

**Effect:** about 45 rock stages (from 0), plain drops to about 50, so the Rock terrain mode and
the "40s With a Lift" card become worth having, as you intended ("Rock is for trails").

## Optional: a little more mud
Mud appears on only 2 stages (South Carolina), so Mud mode and Mud Tires are rarely useful. If you
want, these plain stages could be mud instead: Badlands stage 1 (IN), Turkey Bay stage 2 (KY),
Pee Wee's Crossing stage 2 (MO), Fun Run stage 1 (AR), Tread Lightly stage 1 (FL). Separate
decision from the rock list.

## How to apply
Tell me "apply the rock proposal" (and/or "the mud one too", with any edits). It is a one-line-per-trail
data change in `client/games/mud-steel-glory/js/data.js`; I'd rerun the balance simulator afterwards.
