<?php
/* ==========================================================================
   Furniworld — product options.
   The admin edits options as TEXT (one line per option group, see js/options.js):
       Number of chairs: 4 chairs (as shown) | 5 chairs +5500 | 6 chairs +11000
       Finish: Natural | Dark walnut +5%
       Custom size: +12%
   The database keeps them as rows (table product_options). This is an exact PHP port of Opts.parse() from js/options.js,
   so the text the admin saves always comes back unchanged (see fw_options_text() in catalog.php).
   ========================================================================== */
declare(strict_types=1);
require_once __DIR__ . '/validate.php';
require_once __DIR__ . '/catalog.php';          // fw_num_text() for the pricing code below

function fw_opt_parse_choice(string $s): array {
  $s = fw_trim($s); $add = 0.0; $pct = 0.0; $label = $s;
  /* (*UCP): \s matches Unicode spaces like JavaScript; the sign may be + - or the Unicode minus */
  if (preg_match('/(*UCP)\s*([+\-\x{2212}])\s*\x{20B9}?\s*([0-9,]+(?:\.[0-9]+)?)\s*(%?)\s*$/u', $s, $m, PREG_OFFSET_CAPTURE)) {
    $n = (float)str_replace(',', '', $m[2][0]) * ($m[1][0] === '+' ? 1 : -1);
    $label = fw_trim(substr($s, 0, (int)$m[0][1]));
    if ($m[3][0] !== '') $pct = $n; else $add = $n;
  }
  return ['label' => $label !== '' ? $label : $s, 'add' => $add, 'pct' => $pct];
}

/** @return array{groups: array<int,array{name:string,choices:array}>, custom: ?array} */
function fw_options_parse(string $text): array {
  $groups = []; $custom = null;
  foreach (preg_split('/\r?\n/', $text) as $line) {
    $line = fw_trim($line);
    if ($line === '' || $line[0] === '#') continue;
    $i = strpos($line, ':');
    if ($i === false || $i < 1) continue;
    $name = fw_trim(substr($line, 0, $i));
    $rest = fw_trim(substr($line, $i + 1));
    if (preg_match('/^custom\s*size$/i', $name)) {
      $c = fw_opt_parse_choice('x ' . ($rest !== '' ? $rest : '+0'));
      $custom = ['add' => $c['add'], 'pct' => $c['pct']];
      continue;
    }
    $choices = [];
    foreach (explode('|', $rest) as $part) { $c = fw_opt_parse_choice($part); if ($c['label'] !== '') $choices[] = $c; }
    if ($choices) $groups[] = ['name' => $name, 'choices' => $choices];
  }
  return ['groups' => $groups, 'custom' => $custom];
}

/** JSON-friendly number: 12.0 -> 12 */
function fw_opt_n(float $f) { return (floor($f) == $f && abs($f) < 1e15) ? (int)$f : $f; }

/**
 * optionsText -> rows for product_options  [ ['option_name'=>..,'choices'=>json,'price_addons'=>json], ... ]
 * Throws FwInvalid for problems the admin must fix (two groups with the same name, over-long names, too many choices).
 */
function fw_options_rows(string $text): array {
  if (strlen($text) > 20000) throw new FwInvalid('The options text is too long', 'optionsText');
  $p = fw_options_parse($text);
  $rows = []; $seen = [];
  foreach ($p['groups'] as $g) {
    $name = $g['name'];
    if (fw_strlen($name) > 100) throw new FwInvalid("Option name \"" . substr($name, 0, 30) . "…\" is too long (maximum 100 characters)", 'optionsText');
    $key = function_exists('mb_strtolower') ? mb_strtolower($name, 'UTF-8') : strtolower($name);
    if (isset($seen[$key])) throw new FwInvalid("The option \"$name\" appears twice. Give each option a different name", 'optionsText');
    $seen[$key] = true;
    if (count($g['choices']) > 40) throw new FwInvalid("The option \"$name\" has too many choices (maximum 40)", 'optionsText');
    $labels = []; $addons = [];
    foreach ($g['choices'] as $c) { $labels[] = $c['label']; $addons[] = ['add' => fw_opt_n($c['add']), 'pct' => fw_opt_n($c['pct'])]; }
    $rows[] = ['option_name' => $name,
               'choices'      => json_encode($labels, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
               'price_addons' => json_encode($addons, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)];
  }
  if ($p['custom'] !== null) {
    $rows[] = ['option_name' => 'Custom size', 'choices' => '[]',
               'price_addons' => json_encode(['add' => fw_opt_n($p['custom']['add']), 'pct' => fw_opt_n($p['custom']['pct'])])];
  }
  return $rows;
}

/* ==========================================================================
   STEP 5 — server-side PRICING.  Exact PHP port of Opts.defaults / Opts.get / Opts.unit / Opts.text
   from js/options.js, so the server can price a cart itself and never trusts the browser's numbers.
   !! If you change the smart defaults in js/options.js, change fw_opt_defaults() below the same way.
   !! tests/pricing-parity.php (with tests/pricing-fixtures.json) proves the two agree.
   ========================================================================== */

/** group builder: $list rows are [label, add?, pct?] */
function fw_opt_g(string $name, array $list): array {
  $choices = [];
  foreach ($list as $it) $choices[] = ['label' => (string)$it[0], 'add' => (float)($it[1] ?? 0), 'pct' => (float)($it[2] ?? 0)];
  return ['name' => $name, 'choices' => $choices];
}
/** sizes(): a choice whose % is 0 is the "as shown" one */
function fw_opt_sizes(string $name, array $list): array {
  $rows = [];
  foreach ($list as $it) $rows[] = [$it[0] . (((float)$it[1]) === 0.0 ? ' (as shown)' : ''), 0, $it[1]];
  return fw_opt_g($name, $rows);
}
/** chairsSet(): number-of-chairs group, price per extra chair */
function fw_opt_chairs(int $base, int $per, bool $tableOnly = false): array {
  $opts = $tableOnly ? [0, 4, 5, 6, 8] : [4, 5, 6, 8];
  if (!$tableOnly && !in_array($base, $opts, true)) { $opts[] = $base; sort($opts); }
  $rows = [];
  foreach ($opts as $n) {
    $label = $n === 0 ? 'Table only (no chairs)' : ($n . ' chairs' . ($n === $base ? ' (as shown)' : ''));
    $rows[] = [$label, ($n - $base) * $per];
  }
  return fw_opt_g('Number of chairs', $rows);
}
/** stable "(as shown) first" ordering (same result as the JS sort; written by hand because PHP < 8 sorts are not stable) */
function fw_opt_shown_first(array $rows): array {
  $a = []; $b = [];
  foreach ($rows as $r) { if (strpos((string)$r[0], 'as shown') !== false) $a[] = $r; else $b[] = $r; }
  return array_merge($a, $b);
}

/** the smart default options for a product that has none stored */
function fw_opt_defaults(string $productName, string $category): array {
  $n = function_exists('mb_strtolower') ? mb_strtolower($productName, 'UTF-8') : strtolower($productName);
  $custom = ['add' => 0.0, 'pct' => 12.0];
  $WOOD = fw_opt_g('Wood', [['Teak (as shown)'], ['Sheesham'], ['Oak', 0, 5], ['Walnut', 0, 10]]);
  $FAB  = fw_opt_g('Upholstery', [['Linen blend (as shown)'], ['Cotton canvas'], ['Premium velvet', 3500], ['Leatherette', 6500]]);
  $FIN  = fw_opt_g('Finish', [['Natural matte (as shown)'], ['Honey gloss'], ['Dark walnut stain'], ['White wash']]);
  $SEAT = fw_opt_g('Chair seat', [['Wooden (as shown)'], ['Cushioned fabric', 1200]]);
  $g = [];

  if (preg_match('/modular sofa/', $n)) {
    $g = [fw_opt_g('Configuration', [['3-Seater (as shown)'], ['2-Seater', 0, -22], ['4-Seater', 0, 18], ['L-Shape', 0, 28], ['U-Shape', 0, 48]]), $FAB, $WOOD];
  } elseif (preg_match('/sofa/', $n)) {
    $g = [fw_opt_g('Seating size', [['3-Seater (as shown)'], ['2-Seater', 0, -20], ['4-Seater', 0, 22], ['5-Seater (L-shape)', 0, 35]]), $FAB, $WOOD];
  } elseif (preg_match('/lounge chair|mesh chair/', $n)) {
    $g = [fw_opt_g('Upholstery', [['Standard (as shown)'], ['Premium velvet', 1800], ['Leatherette', 3200]])];
    $custom = null;
  } elseif (preg_match('/coffee table/', $n)) {
    $g = [fw_opt_sizes('Table size', [['110 × 60 cm', 0], ['90 × 50 cm', -8], ['130 × 70 cm', 12]]),
          fw_opt_g('Table top', [['Solid wood (as shown)'], ['Tempered glass inlay', 2500]]), $WOOD];
  } elseif (preg_match('/king bed|platform bed|storage bed/', $n)) {
    $def = preg_match('/meridian/', $n) ? 'Queen' : 'King';
    $beds = fw_opt_shown_first([
      ['Single (3 × 6.25 ft)', 0, -30],
      ['Double (4.5 × 6.25 ft)', 0, -18],
      ['Queen (5 × 6.25 ft)' . ($def === 'Queen' ? ' (as shown)' : ''), 0, $def === 'Queen' ? 0 : -8],
      ['King (6 × 6.25 ft)' . ($def === 'King' ? ' (as shown)' : ''), 0, $def === 'King' ? 0 : 9],
      ['Super King (6.5 × 7 ft)', 0, $def === 'King' ? 14 : 24],
    ]);
    $g = [fw_opt_g('Bed size', $beds),
          fw_opt_g('Headboard', [['Wooden (as shown)'], ['Cushioned panel', 5500]]),
          preg_match('/storage/', $n)
            ? fw_opt_g('Storage', [['Hydraulic lift-up (as shown)'], ['Side drawers', 6500]])
            : fw_opt_g('Bedside tables', [['None'], ['1 piece', 4500], ['2 pieces', 8500]]),
          $WOOD];
  } elseif (preg_match('/walnut dining set/', $n)) {
    $g = [fw_opt_chairs(6, 6500), fw_opt_sizes('Table size', [['180 × 90 cm', 0], ['150 × 90 cm', -10], ['210 × 100 cm', 16]]), $SEAT, $WOOD];
  } elseif (preg_match('/haveli.*dining/', $n)) {
    $g = [fw_opt_chairs(4, 5500), fw_opt_sizes('Table size', [['140 × 80 cm', 0], ['120 × 75 cm', -8], ['160 × 85 cm', 12]]), $SEAT, $WOOD];
  } elseif (preg_match('/round dining/', $n)) {
    $g = [fw_opt_chairs(0, 5000, true), fw_opt_sizes('Table diameter', [['120 cm', 0], ['100 cm', -10], ['135 cm', 14], ['150 cm', 24]]),
          fw_opt_g('Chair seat', [['Wooden'], ['Cushioned fabric', 1200]]), $WOOD];
  } elseif (preg_match('/writing desk|executive desk/', $n)) {
    $exec = (bool)preg_match('/executive/', $n);
    $g = [fw_opt_sizes('Desk size', [[$exec ? '180 × 75 cm' : '140 × 65 cm', 0], [$exec ? '160 × 70 cm' : '120 × 60 cm', -10], [$exec ? '200 × 80 cm' : '160 × 70 cm', 14]]),
          fw_opt_g('Drawers', [['2 drawers (as shown)'], ['3 drawers', 3500], ['4 drawers + cabinet', 7500]]), $WOOD];
  } elseif (preg_match('/wardrobe/', $n) && $category !== 'Custom Furniture') {
    $doors = fw_opt_shown_first([['2 doors', 0, -18], ['3 doors (as shown)'], ['4 doors', 0, 22], ['5 doors', 0, 40]]);
    $g = [fw_opt_g('Number of doors', $doors),
          fw_opt_g('Interior', [['Standard shelves & hanging rail'], ['With full-length mirror', 6500], ['With loft & drawers', 9500]]), $WOOD];
  } elseif (preg_match('/book ?shelf/', $n)) {
    $g = [fw_opt_sizes('Width', [['80 cm', 0], ['100 cm', 14], ['120 cm', 26]]),
          fw_opt_g('Shelves', [['5 shelves (as shown)'], ['6 shelves', 2200], ['7 shelves', 4400]]), $WOOD];
  } elseif (preg_match('/sideboard/', $n)) {
    $cf = $category === 'Custom Furniture';
    $g = [fw_opt_sizes('Length', [[$cf ? '200 cm' : '180 cm', 0], [$cf ? '160 cm' : '150 cm', -12], [$cf ? '240 cm' : '210 cm', 16]]),
          fw_opt_g('Doors & drawers', [['As shown'], ['All doors', -1500], ['Extra drawers', 4500]]), $WOOD];
  } elseif (preg_match('/chest of drawers|tallboy/', $n)) {
    $g = [fw_opt_g('Number of drawers', [['5 drawers (as shown)'], ['4 drawers', 0, -10], ['6 drawers', 0, 14]]), $WOOD];
  } elseif (preg_match('/mirror console/', $n)) {
    $g = [fw_opt_g('Mirror size', [['As shown'], ['Larger mirror', 0, 12]]),
          fw_opt_g('Frame', [['Natural wood (as shown)'], ['Brass finish', 2800]])];
  } elseif (preg_match('/vase|console/', $n)) {
    $g = [fw_opt_g('Set', [['Console + vase set (as shown)'], ['Console only', 0, -22], ['Console + 2 vase sets', 0, 18]]), $WOOD];
  } elseif (preg_match('/bench/', $n)) {
    $g = [fw_opt_sizes('Length', [['150 cm', 0], ['120 cm', -15], ['180 cm', 20]]),
          fw_opt_g('Cushion', [['None (as shown)'], ['Weather-proof cushion', 2800]]),
          fw_opt_g('Wood', [['Teak (as shown)']])];
  } elseif (preg_match('/lounge pair/', $n)) {
    $g = [fw_opt_g('Set', [['2 lounge chairs (as shown)'], ['2 chairs + side table', 6500], ['4 chairs + 2 side tables', 0, 92]]),
          fw_opt_g('Cushion colour', [['Sand (as shown)'], ['Charcoal'], ['Olive']])];
  } elseif (preg_match('/bespoke/', $n)) {
    $w = (bool)preg_match('/wardrobe/', $n);
    $g = [fw_opt_sizes('Width', [[$w ? '300 cm' : '200 cm', 0], [$w ? '240 cm' : '160 cm', -14], [$w ? '360 cm' : '240 cm', 16]]), $FIN, $WOOD];
  } else {
    $g = [$FIN, $WOOD];
  }
  return ['groups' => $g, 'custom' => $custom];
}

/** Opts.get(): the product's own options text if it has any, otherwise the smart defaults */
function fw_opt_config(string $optionsText, string $productName, string $category): array {
  if (fw_trim($optionsText) !== '') {
    $c = fw_options_parse($optionsText);
    if ($c['groups'] || $c['custom'] !== null) return $c;
  }
  return fw_opt_defaults($productName, $category);
}

/** JavaScript's Math.round(n / 10) * 10  (halves round UP, also for negatives; PHP's round() would differ) */
function fw_r10(float $n): float { return floor($n / 10 + 0.5) * 10; }
/** Opts.base(): the sale price when there is a real discount, else the price */
function fw_opt_base(float $price, float $discount): float { return ($discount > 0 && $discount < $price) ? $discount : $price; }
/** Opts.amt() */
function fw_opt_amt(float $base, array $c): float { return fw_r10((float)($c['add'] ?? 0) + $base * (float)($c['pct'] ?? 0) / 100); }

/**
 * Price one cart line's choices.
 * $sel  = ['Group name' => 'Choice label', ...]   $size = null | ['l'=>num,'w'=>num,'h'=>num]
 * Returns ['extra' => ₹ added to the base price, 'text' => the options sentence, 'sizeText' => '' | '120 × 60 × 75 cm'].
 * A choice that no longer exists (the admin edited the options after the visitor added the item) throws FwInvalid.
 */
function fw_opt_resolve(array $cfg, float $base, array $sel, ?array $size, string $productName): array {
  $extra = 0.0; $bits = [];
  foreach ($cfg['groups'] as $g) {
    $want = $sel[$g['name']] ?? null;
    $choice = null;
    if ($want === null) { $choice = $g['choices'][0]; }
    else { foreach ($g['choices'] as $c) { if ($c['label'] === $want) { $choice = $c; break; } } }
    if ($choice === null) throw new FwInvalid("The options for \"$productName\" have changed since you added it. Please remove it from your cart and add it again", 'items');
    $extra += fw_opt_amt($base, $choice);
    $label = (string)preg_replace('/ \(as shown\)$/', '', $choice['label']);
    if ($label !== '') $bits[] = $g['name'] . ': ' . $label;
  }
  $sizeText = '';
  if ($size !== null) {
    if ($cfg['custom'] === null) throw new FwInvalid("\"$productName\" cannot be made in a custom size", 'items');
    $extra += fw_opt_amt($base, $cfg['custom']);
    $sizeText = fw_num_text($size['l']) . ' × ' . fw_num_text($size['w']) . ' × ' . fw_num_text($size['h']) . ' cm';
    $bits[] = 'Custom size: ' . $sizeText;
  }
  return ['extra' => $extra, 'text' => implode(' · ', $bits), 'sizeText' => $sizeText];
}
