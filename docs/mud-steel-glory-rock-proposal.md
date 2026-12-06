# Rock-stage proposal (applied 2026-12-05; see the end)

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

## Applied (2026-12-05)
Owner: "implement rock stages and mud stages. There shouldn't be any plain. Every stage and obstacle should have a terrain." The rock and mud proposals above were applied, and every remaining plain stage got the terrain its real trail is known for (creek crossings → water, Southern red clay → mud, desert washes → sand). Obstacles already always had a terrain. Totals: rock 58, sand 27, mud 22, water 10, snow 10, plain 0.

| Trail | State | Stages |
|---|---|---|
| Switchback to “Who's Your Daddy” | AL | 31R 32M 29R |
| Uphill Both Ways | AL | 30M 31R 32R |
| Backway to Crown King | AZ | 39S 38S 41R 41R |
| Fun Run | AR | 30M 31R 29W |
| Dusy Ershim | CA | 47R 49S 51R 50S 52R |
| Gold Mountain | CA | 27S 30R 32S |
| Holcomb Creek | CA | 40R 38S 41W 43R |
| The Rubicon Trail | CA | 53R 48W 50R 49S 51N |
| Black Bear Pass | CO | 30N 32N 30R |
| Holy Cross | CO | 50N 52R 48N 51N 53R |
| Tread Lightly 4WD Way | FL | 20M 21S |
| Beasley Knob | GA | 21R 22M |
| Badlands Adventure Trail | IN | 29M 31R 30W |
| Rattlesnake Alley | KS | 22R 19M |
| Turkey Bay | KY | 31S 29M 30R |
| Wolf Den Run | MD | 17R |
| Holly Oaks ORV Park | MI | 18S |
| Mesabi Mountain ORV Trail | MN | 30R 28S 29S |
| Guard Rail | MO | 32R 31S 28M |
| Pee Wee's Crossing | MO | 27W 30M 28R |
| Black Tail Wild Bill Trail | MT | 40R 38N 41N 40M |
| Rocky Gap | NV | 30R 28S 32R |
| Jericho Mountain 4x4 Trail | NH | 37W 40R 38M 42N |
| Dickey Bell Trail | NC | 29M 30R 31M |
| Firebreak | OR | 39W 39N 41R 40M |
| Crawl Daddy | PA | 30R 32R 30M |
| Barney Rubble | PA | 42W 40S 38R 40S |
| Gulches Off-road Vehicle Park | SC | 23M 24M |
| Panther Rock Trail | TN | 22R 22M |
| Trail #26 | TN | 31M 30R 29M |
| Black Gap 4x4 Trail | TX | 33S 27R 31S |
| Hidden Falls Adventure Park | TX | 41R 39W 39R 41W |
| Fins and Things | UT | 33S 30R 32R |
| Hell's Revenge | UT | 50R 52R 48S 53R 49S |
| Poison Spider | UT | 41R 42S 39S 40R |
| Pritchett Canyon | UT | 53R 50S 53R 52S 51R |
| Top of the World | UT | 38R 39R 40S 41R |
| Peters Mill Run | VA | 22M 23R |
| Bearwallow | WV | 18R |
| Rock Crawler | WI | 32R 33R 32R |
