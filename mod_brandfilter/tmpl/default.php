<?php
/**
 * Layout of the brand filter. Override it in
 * templates/yootheme/html/mod_brandfilter/default.php if needed.
 *
 * @var array                      $brands
 * @var \Joomla\Registry\Registry  $params
 * @var \stdClass                  $module
 */

defined('_JEXEC') or die;

$e    = static fn ($value) => htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
$keys = static fn ($item) => htmlspecialchars(json_encode($item->keys, JSON_UNESCAPED_UNICODE), ENT_QUOTES, 'UTF-8');

$showAll    = (bool) $params->get('show_all', 1);
$showTitles = $params->get('show_titles', 'nologo');
$accent     = trim((string) $params->get('accent', ''));

$classes = ['bf'];
if ($params->get('muted_logos', 1)) {
	$classes[] = 'bf--muted';
}
if ($suffix = trim((string) $params->get('moduleclass_sfx', ''))) {
	$classes[] = $suffix;
}
?>
<div id="bf-<?= (int) $module->id ?>"
	class="<?= $e(implode(' ', $classes)) ?>"
	data-bf
	data-bf-target="<?= $e($params->get('target', '.js-brand-grid')) ?>"
	data-bf-mode="<?= $e($params->get('tag_value', 'auto')) ?>"
	<?php if ($params->get('load_more', 1)) : ?>
	data-bf-more="<?= max(1, (int) $params->get('more_rows', 3)) ?>"
	data-bf-more-auto="<?= $params->get('more_auto', 1) ? '1' : '0' ?>"
	data-bf-more-delay="<?= max(0, (int) $params->get('more_delay', 600)) ?>"
	data-bf-more-label="<?= $e($params->get('more_label', 'Περισσότερα προϊόντα')) ?>"
	data-bf-more-button="<?= $e($params->get('more_button', 'default')) ?>"
	<?php endif; ?>
	data-bf-wrap="<?= $e($params->get('wrap', 'scroll')) ?>"
	data-bf-hash="<?= $params->get('use_hash', 1) ? '1' : '0' ?>"
	data-bf-hide-empty="<?= $params->get('hide_empty', 1) ? '1' : '0' ?>"
	<?php if ($accent !== '') : ?>style="--bf-accent: <?= $e($accent) ?>"<?php endif; ?>>

	<div class="bf-brands" role="group" aria-label="Μάρκες">
		<?php if ($showAll) : ?>
			<button type="button" class="bf-brand bf-brand--all bf-current" data-bf-brand="" data-bf-filter="" uk-filter-control="" aria-pressed="true">
				<span class="bf-brand-title"><?= $e($params->get('all_label', 'Όλα τα προϊόντα')) ?></span>
			</button>
		<?php endif; ?>

		<?php foreach ($brands as $brand) : ?>
			<button type="button" class="bf-brand" data-bf-brand="<?= $e($brand->alias) ?>" data-bf-keys="<?= $keys($brand) ?>" data-bf-filter="<?= $e($brand->filter) ?>" uk-filter-control="filter: <?= $e($brand->filter) ?>" aria-pressed="false">
				<?php if ($brand->image) : ?>
					<img class="bf-brand-logo" src="<?= $e($brand->image) ?>" alt="<?= $e($brand->alt) ?>" loading="lazy">
				<?php endif; ?>
				<?php if (!$brand->image || $showTitles === 'always') : ?>
					<span class="bf-brand-title"><?= $e($brand->title) ?></span>
				<?php endif; ?>
			</button>
		<?php endforeach; ?>
	</div>

	<?php // Each brand's subcategories; the script moves those of the chosen brand into the Grid's filter menu. ?>
	<?php foreach ($brands as $brand) : ?>
		<?php if ($brand->subs) : ?>
			<ul class="bf-subs" data-bf-subs="<?= $e($brand->alias) ?>" hidden>
				<li class="bf-sub" data-bf-sub="" data-bf-keys="<?= $keys($brand) ?>" data-bf-filter="<?= $e($brand->filter) ?>" uk-filter-control="filter: <?= $e($brand->filter) ?>">
					<a href><?= $e($params->get('sub_all_label', 'Όλα')) ?></a>
				</li>
				<?php foreach ($brand->subs as $sub) : ?>
					<li class="bf-sub" data-bf-sub="<?= $e($sub->alias) ?>" data-bf-keys="<?= $keys($sub) ?>" data-bf-filter="<?= $e($sub->filter) ?>" uk-filter-control="filter: <?= $e($sub->filter) ?>">
						<a href><?= $e($sub->title) ?></a>
					</li>
				<?php endforeach; ?>
			</ul>
		<?php endif; ?>
	<?php endforeach; ?>
</div>
