<?php
/**
 * Brand Filter for a YOOtheme Pro Grid element (Joomla articles).
 *
 * Reads the chosen brand categories and their subcategories, and renders the two-level filter. The script in
 * media/mod_brandfilter/js moves it into the Grid's own uk-filter container,
 * replacing YOOtheme's plain tag menu.
 */

defined('_JEXEC') or die;

use Joomla\CMS\Categories\Categories;
use Joomla\CMS\Factory;
use Joomla\CMS\Helper\ModuleHelper;
use Joomla\CMS\HTML\HTMLHelper;
use Joomla\CMS\Uri\Uri;

/** @var \Joomla\Registry\Registry $params */
/** @var \stdClass $module */

$brandIds = array_filter(array_map('intval', (array) $params->get('brand_categories', [])));
$tagMode  = (string) $params->get('tag_value', 'auto');

if (!$brandIds) {
	return;
}

$categories = Categories::getInstance('Content');
$brandNodes = [];

foreach ($brandIds as $brandId) {
	// Unpublished or not accessible categories come back empty.
	if ($node = $categories->get($brandId)) {
		$brandNodes[] = $node;
	}
}

// Same order as the Category Manager.
usort($brandNodes, static fn ($a, $b) => (int) $a->lft <=> (int) $b->lft);

// The keys YOOtheme may write into an item's data-tag for this category,
// depending on what the Grid's Tags field is mapped to. YOOtheme trims a tag
// and turns its spaces into dashes.
$modes = ['id', 'alias', 'title'];

$tagKey = static function ($node, string $mode): string {
	switch ($mode) {
		case 'alias':
			$value = $node->alias;
			break;
		case 'title':
			$value = strip_tags($node->title);
			break;
		default:
			$value = (string) $node->id;
	}

	return str_replace(' ', '-', trim($value));
};

// A category and every category below it, as keys for each mode.
$collect = static function ($node) use (&$collect, $tagKey, $modes): array {
	$keys = [];

	foreach ($modes as $mode) {
		$keys[$mode] = [$tagKey($node, $mode)];
	}

	foreach ($node->getChildren() as $child) {
		foreach ($collect($child) as $mode => $childKeys) {
			$keys[$mode] = array_merge($keys[$mode], $childKeys);
		}
	}

	return array_map(static fn ($list) => array_values(array_unique(array_filter($list, 'strlen'))), $keys);
};

// The uk-filter-control selector that matches any of the given keys.
// The script picks the mode that matches the grid and rewrites it if needed.
$selector = static function (array $keys) use ($tagMode): string {
	$parts = [];

	foreach ($keys[$tagMode === 'auto' ? 'id' : $tagMode] ?? $keys['id'] as $key) {
		$parts[] = "[data-tag~='" . addcslashes($key, "'\\") . "']";
	}

	return implode(', ', $parts);
};

$imageUrl = static function (string $image): string {
	if ($image === '') {
		return '';
	}

	$url = HTMLHelper::_('cleanImageURL', $image)->url;

	return preg_match('#^([a-z][a-z0-9+.-]*:|//)#i', $url) ? $url : Uri::root(true) . '/' . ltrim($url, '/');
};

$brands = [];

foreach ($brandNodes as $brandNode) {
	$brandParams = $brandNode->getParams();
	$brand       = (object) [
		'alias'  => $brandNode->alias,
		'title'  => $brandNode->title,
		'image'  => $imageUrl((string) $brandParams->get('image', '')),
		'alt'    => (string) $brandParams->get('image_alt', '') ?: $brandNode->title,
		'keys'   => $collect($brandNode),
		'subs'   => [],
	];

	foreach ($brandNode->getChildren() as $subNode) {
		$brand->subs[] = (object) [
			'alias'  => $subNode->alias,
			'title'  => $subNode->title,
			'keys'   => $collect($subNode),
		];
	}

	$brand->filter = $selector($brand->keys);

	foreach ($brand->subs as $sub) {
		$sub->filter = $selector($sub->keys);
	}

	$brands[] = $brand;
}

if (!$brands) {
	return;
}

$wa = Factory::getApplication()->getDocument()->getWebAssetManager();
$wa->registerAndUseStyle('mod_brandfilter', 'mod_brandfilter/brandfilter.css');
$wa->registerAndUseScript('mod_brandfilter', 'mod_brandfilter/brandfilter.js', [], ['defer' => true]);

require ModuleHelper::getLayoutPath('mod_brandfilter', $params->get('layout', 'default'));
