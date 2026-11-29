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
