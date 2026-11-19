"""Refresh the generated data inside shared/world-map.js from out.json."""
import json, re, pathlib
here = pathlib.Path(__file__).resolve().parent
target = here.parent.parent / 'shared' / 'world-map.js'
d = json.load(open(here / 'out.json'))
js = target.read_text()
def swap(name, value):
    global js
    js, n = re.subn(rf'const {name} = .*?;\n', lambda m: f'const {name} = {value};\n', js, count=1, flags=re.S)
    assert n == 1, name
swap('GRID_SIZE', d['grid'])
swap('TERRITORIES', json.dumps(d['territories'], separators=(',', ':')))
swap('COAST_PATH', json.dumps(d['coast']))
swap('ADJACENCY', json.dumps(d['adjacency'], separators=(',', ':')))
swap('SEA_ROUTES', json.dumps(d['routes'], separators=(',', ':')))
target.write_text(js)
print('wrote', target)
