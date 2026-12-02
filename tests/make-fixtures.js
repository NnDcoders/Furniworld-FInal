/* Generates tests/pricing-fixtures.json by running the REAL js/options.js in Node.
   Re-run after changing js/options.js:   node tests/make-fixtures.js            */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../js/options.js'), 'utf8');
const Opts = new Function(src + '\n;return Opts;')();

const products = [
  ['Aria Modular Sofa', 'Living Room'], ['Oslo 3-Seater Sofa', 'Living Room'], ['Nordic Lounge Chair', 'Living Room'], ['Ergo Mesh Chair', 'Office'],
  ['Teak Coffee Table', 'Living Room'], ['Royal King Bed', 'Bedroom'], ['Meridian Platform Bed', 'Bedroom'], ['Heritage Storage Bed', 'Bedroom'],
  ['Walnut Dining Set', 'Dining'], ['Haveli Teak Dining Table', 'Dining'], ['Round Dining Table', 'Dining'],
  ['Classic Writing Desk', 'Office'], ['Boss Executive Desk', 'Office'], ['Sliding Wardrobe', 'Bedroom'], ['Bespoke Wardrobe', 'Custom Furniture'], ['Wardrobe Deluxe', 'Custom Furniture'],
  ['Open Bookshelf', 'Living Room'], ['Teak Sideboard', 'Dining'], ['Bespoke Sideboard', 'Custom Furniture'], ['Tallboy Chest of Drawers', 'Bedroom'],
  ['Mirror Console', 'Decor'], ['Console and Vase', 'Decor'], ['Garden Bench', 'Outdoor'], ['Outdoor Lounge Pair', 'Outdoor'], ['Bespoke Bookcase', 'Custom Furniture'], ['Plain Stool', 'Living Room'],
];
const prices = [[24999, 0], [18500, 15999], [12345, 9999], [99990, 79990], [4995, 4500]];
const stored = [
  'Number of chairs: 4 | 5 +5500 | 6 +11000\nFinish: Natural | Dark walnut +5% | Light oak -8%\nCustom size: +12%',
  'Size: Small -10% | Medium | Large +17.5%\nCustom size: +9%',
  'Colour: Red | Blue +1250 | Green -999',
];
const out = [];
const add = (p, optionsText, price, discountPrice, sel, size) => {
  const prod = { name: p[0], category: p[1], price, discountPrice, optionsText };
  const line = { sel, size };
  const u = Opts.unit(prod, line);
  out.push({ name: p[0], category: p[1], price, discountPrice, optionsText, sel, size, expected: { sale: u.sale, mrp: u.mrp, extra: u.extra, text: Opts.text(prod, line) } });
};
let n = 0;
for (const p of products) for (const [price, dp] of prices) {
  const prod = { name: p[0], category: p[1], price, discountPrice: dp, optionsText: '' };
  const cfg = Opts.get(prod), def = Opts.defSel(prod);
  const size = cfg.custom ? { l: '120', w: '60.5', h: '75' } : null;
  add(p, '', price, dp, def, null);
  if (size) add(p, '', price, dp, def, size);
  cfg.groups.forEach(g => g.choices.forEach(c => { const s = { ...def, [g.name]: c.label }; add(p, '', price, dp, s, null); if (size) add(p, '', price, dp, s, size); }));
}
for (const t of stored) for (const [price, dp] of prices) {
  const prod = { name: 'Anything', category: 'X', price, discountPrice: dp, optionsText: t };
  const cfg = Opts.get(prod), def = Opts.defSel(prod);
  cfg.groups.forEach(g => g.choices.forEach(c => { const s = { ...def, [g.name]: c.label }; add(['Anything', 'X'], t, price, dp, s, cfg.custom ? { l: '100', w: '50', h: '40' } : null); }));
}
fs.writeFileSync(path.join(__dirname, 'pricing-fixtures.json'), JSON.stringify(out));
console.log('wrote', out.length, 'fixtures');
