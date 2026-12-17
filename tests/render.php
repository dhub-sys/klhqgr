<?php
/**
 * Renders the module outside Joomla, with stand-ins for the few Joomla classes
 * it uses, and prints a page shaped like a YOOtheme Grid with Filter enabled.
 *
 *   php tests/render.php > demo/index.html
 */

namespace Joomla\Registry {
	class Registry
	{
		public function __construct(private array $data = []) {}
		public function get($key, $default = null) { return $this->data[$key] ?? $default; }
	}
}

namespace Joomla\CMS\Categories {
	use Joomla\Registry\Registry;

	class Node
	{
		public array $children = [];
		public int $lft;
		public function __construct(public int $id, public string $title, public string $alias, private array $params = []) { $this->lft = $id; }
		public function getChildren() { return $this->children; }
		public function getParams() { return new Registry($this->params); }
		public function add(Node ...$nodes) { array_push($this->children, ...$nodes); return $this; }
	}

	class Categories
	{
		public static array $tree = [];
		public static function getInstance($extension) { return new self(); }
		public function get($id) { return self::$tree[$id] ?? null; }
	}
}

namespace Joomla\CMS\HTML {
	class HTMLHelper
	{
		public static function _($key, $value) { return (object) ['url' => explode('#', $value)[0]]; }
	}
}

namespace Joomla\CMS\Uri {
	class Uri
	{
		public static function root($pathonly = false) { return ''; }
	}
}

namespace Joomla\CMS {
	class Factory
	{
		public static function getApplication()
		{
			return new class {
				public function getDocument()
				{
					return new class {
						public function getWebAssetManager()
						{
							return new class {
								public function __call($name, $args) { return $this; }
							};
						}
					};
				}
			};
		}
	}
}

namespace Joomla\CMS\Helper {
	class ModuleHelper
	{
		public static function getLayoutPath($module, $layout) { return dirname(__DIR__) . "/$module/tmpl/$layout.php"; }
	}
}

namespace {
	use Joomla\CMS\Categories\Categories;
	use Joomla\CMS\Categories\Node;
	use Joomla\Registry\Registry;

	const _JEXEC = 1;

	$logo = fn ($name, $color) => 'data:image/svg+xml,' . rawurlencode(
		'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><rect width="200" height="60" rx="8" fill="' . $color . '"/>'
		. '<text x="100" y="38" font-family="Arial" font-size="22" font-weight="bold" fill="#fff" text-anchor="middle">' . $name . '</text></svg>'
	);

	// Brands at the top level, each with its product types, as on the site.
	$brands = [
		(new Node(10, 'Nicochem', 'nicochem', ['image' => $logo('NICOCHEM', '#0b6e4f') . '#joomlaImage://local-images/nicochem.svg']))->add(
			new Node(11, 'Απορρυπαντικά πιάτων', 'aporrypantika-piaton'),
			new Node(12, 'Σαπούνια', 'sapounia'),
			new Node(13, 'Καθαριστικό WC', 'katharistiko-wc'),
			new Node(14, 'Χωρίς προϊόντα', 'adeia'),
		),
		(new Node(20, 'Powerchem', 'powerchem', ['image' => $logo('POWERCHEM', '#c0392b')]))->add(
			new Node(21, 'Απορρυπαντικά πιάτων', 'aporrypantika-piaton'),
			new Node(22, 'Σαπούνια', 'sapounia'),
		),
		new Node(30, 'Delta Cleaning', 'delta-cleaning'),
	];
	// Every category by ID, to write the items' tags.
	$all = [];
	$walk = function ($node) use (&$walk, &$all) {
		$all[$node->id] = $node;
		array_map($walk, $node->children);
	};
	foreach ($brands as $brand) {
		Categories::$tree[$brand->id] = $brand;
		$walk($brand);
	}
	unset($brands);

	// What the Grid's Tags field is mapped to: id (default), title, alias or none.
	$itemTags = $argv[1] ?? 'id';

	$params = new Registry([
		// Chosen out of order: the filter follows the Category Manager.
		'brand_categories' => ['30', '10', '20'],
		'target'        => '.js-brand-grid',
		'tag_value'     => $argv[2] ?? 'auto',
		'show_all'      => 1,
		'use_hash'      => 1,
		'wrap'          => $argv[3] ?? 'scroll',
		'hide_empty'    => 1,
		'muted_logos'   => 1,
		// Load more: on, 3 rows, automatic; BF_PARAMS (JSON) changes any setting for a test.
	] + (json_decode((string) getenv('BF_PARAMS'), true) ?: []));
	$module = (object) ['id' => 101];

	ob_start();
	require dirname(__DIR__) . '/mod_brandfilter/mod_brandfilter.php';
	$filter = ob_get_clean();

	$products = [
		[11, 'Nicochem Υγρό πιάτων λεμόνι 4L'], [11, 'Nicochem Υγρό πιάτων 1L'],
		[12, 'Nicochem Κρεμοσάπουνο 5L'], [13, 'Nicochem WC gel 750ml'],
		[10, 'Nicochem Γενικό καθαριστικό (χωρίς υποκατηγορία)'],
		[21, 'Powerchem Υγρό πιάτων 4L'], [22, 'Powerchem Σαπούνι χεριών 500ml'],
		[30, 'Delta Cleaning Χλώριο 4L'], [30, 'Delta Cleaning Τζάμια 750ml'],
	];

	// BF_MANY=n adds n more products, to try the load more.
	$cycle = [11, 12, 13, 21, 22, 30];
	for ($i = 1; $i <= (int) getenv('BF_MANY'); $i++) {
		$products[] = [$cycle[$i % count($cycle)], 'Προϊόν ' . $i];
	}

	$items = '';
	foreach ($products as [$cat, $title]) {
		$tag = match ($itemTags) {
			'title' => str_replace(' ', '-', $all[$cat]->title),
			'alias' => $all[$cat]->alias,
			'none'  => '',
			default => (string) $cat,
		};
		$items .= "\n\t\t\t<div data-tag=\"" . htmlspecialchars($tag) . "\"><div class=\"el-item uk-card uk-card-default uk-card-body\"><h3 class=\"el-title uk-card-title\">"
			. htmlspecialchars($title) . "</h3></div></div>";
	}

	// YOOtheme's own tag menu, which the module replaces.
	$tags = $itemTags === 'none' ? [] : array_unique(array_map(fn ($p) => match ($itemTags) {
		'title' => str_replace(' ', '-', $all[$p[0]]->title),
		'alias' => $all[$p[0]]->alias,
		default => (string) $p[0],
	}, $products));
	$nav = "<li class=\"uk-active\" uk-filter-control><a href>All</a></li>";
	foreach ($tags as $tag) {
		// As YOOtheme 5 writes it.
		$nav .= '<li uk-filter-control="' . htmlspecialchars(json_encode(['filter' => "[data-tag~=\"$tag\"]"])) . '"><a href>' . htmlspecialchars($tag) . '</a></li>';
	}
	?>
<!DOCTYPE html>
<html lang="el">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>Brand Filter: demo</title>
	<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/uikit@3/dist/css/uikit.min.css">
	<link rel="stylesheet" href="../mod_brandfilter/media/css/brandfilter.css">
	<script src="https://cdn.jsdelivr.net/npm/uikit@3/dist/js/uikit.min.js"></script>
	<script src="../mod_brandfilter/media/js/brandfilter.js" defer></script>
</head>
<body>
<div class="uk-section">
	<div class="uk-container">
		<h1>Προϊόντα</h1>

		<!-- Where the module sits (Builder "Module" element or a module position) -->
		<?= $filter ?>

		<!-- A YOOtheme Grid element with Filter enabled (Style: Tabs) and class js-brand-grid -->
		<!-- grid -->
		<div uk-filter="target: .js-filter; animation: fade" class="js-brand-grid uk-margin">
			<ul class="el-nav uk-tab uk-margin"><?= $nav ?></ul>
			<div class="uk-grid js-filter uk-child-width-1-2@s uk-child-width-1-3@m uk-grid-match" uk-grid><?= $items ?>
			</div>
		</div>
		<!-- /grid -->
	</div>
</div>
</body>
</html>
<?php
}
