<?php
/* ==========================================================================
   Proves the PHP pricing (api/lib/options.php) gives exactly the same prices and option text as the browser (js/options.js).
   Run from the website root:      php tests/pricing-parity.php
   Expected last line:             ALL <n> CASES MATCH
   Regenerate the cases after editing js/options.js:   node tests/make-fixtures.js
   ========================================================================== */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
require __DIR__ . '/../api/lib/options.php';

$fx = json_decode((string)file_get_contents(__DIR__ . '/pricing-fixtures.json'), true);
if (!is_array($fx)) { fwrite(STDERR, "Cannot read pricing-fixtures.json\n"); exit(2); }

$bad = 0;
foreach ($fx as $i => $f) {
  $label = $f['name'] . ' | ' . json_encode($f['sel'], JSON_UNESCAPED_UNICODE) . ($f['size'] ? ' | custom size' : '') . ' | price ' . $f['price'] . '/' . $f['discountPrice'];
  try {
    $cfg  = fw_opt_config((string)$f['optionsText'], (string)$f['name'], (string)$f['category']);
    $base = fw_opt_base((float)$f['price'], (float)$f['discountPrice']);
    $size = $f['size'] === null ? null : ['l' => (float)$f['size']['l'], 'w' => (float)$f['size']['w'], 'h' => (float)$f['size']['h']];
    $r    = fw_opt_resolve($cfg, $base, (array)$f['sel'], $size, (string)$f['name']);
    $sale = $base + $r['extra'];
    $mrp  = (float)$f['price'] + $r['extra'];
  } catch (Throwable $e) {
    $bad++; echo "FAIL (exception) #$i $label\n   " . $e->getMessage() . "\n"; continue;
  }
  $ex = $f['expected'];
  if (abs($sale - $ex['sale']) > 0.005 || abs($mrp - $ex['mrp']) > 0.005 || abs($r['extra'] - $ex['extra']) > 0.005 || $r['text'] !== $ex['text']) {
    $bad++;
    echo "FAIL #$i $label\n   php : sale $sale  mrp $mrp  extra {$r['extra']}  text \"{$r['text']}\"\n   js  : sale {$ex['sale']}  mrp {$ex['mrp']}  extra {$ex['extra']}  text \"{$ex['text']}\"\n";
    if ($bad >= 15) { echo "... stopping after 15 failures\n"; break; }
  }
}
echo $bad === 0 ? 'ALL ' . count($fx) . " CASES MATCH\n" : "$bad MISMATCH(ES)\n";
exit($bad === 0 ? 0 : 1);
