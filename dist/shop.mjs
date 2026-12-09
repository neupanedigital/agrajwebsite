import { catalog } from './catalog.mjs';

const categories = {
  all: 'All snacks',
  dalmoth: 'Dalmoth & Furandana',
  nuts: 'Peanuts & Nuts',
  roasted: 'Chana & Makai',
  spicy: 'Bhujiya & Matar',
  combos: 'Combo Packs',
  family: 'Family Sizes',
  bulk: 'Bulk Packs',
};
const featured = ['155901442', '129338889', '129467027', '129467025', '453201449', '129360250', '129801225', '130096163'];
const list = [...catalog].sort((a, b) => {
  const rank = id => featured.includes(id) ? featured.indexOf(id) : featured.length;
  return rank(a.id) - rank(b.id);
});
const byId = new Map(list.map(p => [p.id, p]));
const $ = selector => document.querySelector(selector);
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const escape = value => String(value).replace(/[&<>"']/g, letter => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[letter]);
const money = amount => 'Rs. ' + new Intl.NumberFormat('en-NP').format(amount);
const daraz = item => 'https://www.daraz.com.np/products/i' + item.id + '.html';
const panel = $('#panel');
const catalogSearch = $('#search');
const pageParams = new URLSearchParams(location.search);
const maxQuantity = 99;
let shown = 12;
let category = 'all';
let mode = '';
let detail = null;
let photoIndex = 0;
let quantity = 1;
let toastTimer;
let lastControl;

function readStorage(key, fallback) {
  try { return JSON.parse(localStorage.getItem('agraj-' + key)) ?? fallback; }
  catch { return fallback; }
}
function saveStorage(key, value) {
  try { localStorage.setItem('agraj-' + key, JSON.stringify(value)); }
  catch { /* The current session still works when storage is unavailable. */ }
}
const storedBag = readStorage('bag', {});
let bag = Object.fromEntries(Object.entries(storedBag).filter(([id, count]) =>
  byId.get(id)?.available && Number.isInteger(count) && count > 0 && count <= maxQuantity));
const savedFavorites = readStorage('favorites', []);
let wishlist = new Set(Array.isArray(savedFavorites) ? savedFavorites.filter(id => byId.has(id)) : []);

const normalize = value => value.toLowerCase().replace(/\b(\d+)\s*(kg|gm|g)\b/g, '$1 $2').replace(/\bgm\b/g, 'g').replace(/[^a-z0-9\s]+/g, ' ').trim();
function packWeightInGrams(weight) {
  const match = /^(\d+(?:\.\d+)?)\s*(kg|g|gm)$/i.exec(weight.trim());
  if (!match) return 0;
  return Number(match[1]) * (match[2].toLowerCase() === 'kg' ? 1000 : 1);
}
const isFamily = item => item.category === 'combos' || packWeightInGrams(item.weight) >= 1000;
const isBulk = item => packWeightInGrams(item.weight) > 5000;
function matchesCategory(item) {
  if (category === 'bulk') return isBulk(item);
  return category === 'all' || category === item.category || (category === 'family' && isFamily(item));
}
const image = (item, index = 0, alt = item.name, options = '') => item.images[index]
  ? '<img src="' + escape(item.images[index]) + '" alt="' + escape(alt) + '" ' + options + '>'
  : '<span class="placeholder">Photo unavailable</span>';
const stock = item => '<span class="stock' + (item.available ? '' : ' sold') + '">' + (item.available ? 'In stock' : 'Sold out') + '</span>';
const wishButton = item => '<button class="icon-button favorite" data-action="favorite" data-id="' + item.id + '" aria-label="Save ' + escape(item.name) + ' to wishlist" aria-pressed="' + wishlist.has(item.id) + '">' + icon('heart') + '</button>';
const buyNow = item => '<a class="button button-wine" href="' + daraz(item) +
  '" target="_blank" rel="noopener noreferrer" aria-label="Buy Now: ' + escape(item.name) + ' on Daraz (opens in a new tab)">Buy Now</a>';

function renderCategories() {
  $('#categories-list').innerHTML = Object.entries(categories).map(([id, label]) =>
    '<button class="chip" data-action="category" data-category="' + id + '" aria-pressed="' + (id === category) + '">' + label + '</button>').join('');
}
function productCard(item) {
  const actions = item.available
    ? buyNow(item) + '<button class="button button-outline" data-action="add" data-id="' + item.id +
      '" aria-label="Add ' + escape(item.name) + ' to bag">' + icon('plus') + ' Add to bag</button>'
    : '<button class="button button-outline" disabled>Sold out</button>';
  return '<article class="card"><button class="card-photo" data-action="detail" data-id="' + item.id + '" aria-label="View ' + escape(item.name) + '">' +
    image(item, 0, item.name, 'loading="lazy" decoding="async"') + '</button>' + wishButton(item) +
    '<div class="card-content"><p class="card-meta"><span>' + escape(item.weight) + '</span>' + stock(item) + '</p>' +
    '<h3 class="card-name"><button class="text-button" data-action="detail" data-id="' + item.id + '">' + escape(item.name) + '</button></h3>' +
    '<div class="card-bottom"><span class="price">' + money(item.price) + '</span><div class="card-actions">' +
    actions + '</div></div></div></article>';
}
function renderProducts() {
  const words = normalize($('#search').value).split(/\s+/).filter(Boolean);
  const ceiling = Number($('#price').value) || Infinity;
  const inStock = $('#in-stock').checked;
  const results = list.filter(item => {
    const searchable = normalize(item.name + ' ' + item.weight + ' ' + categories[item.category]);
    return matchesCategory(item) && item.price <= ceiling && (!inStock || item.available) && words.every(word => searchable.includes(word));
  });
  const sorts = {
    low: (a, b) => a.price - b.price,
    high: (a, b) => b.price - a.price,
    name: (a, b) => a.name.localeCompare(b.name),
  };
  const compare = sorts[$('#sort').value];
  if (compare) results.sort(compare);
  const countLabel = results.length + (results.length === 1 ? ' product' : ' products');
  $('#result-count').textContent = category === 'bulk' ? countLabel + ' · Packs over 5 kg' : countLabel;
  const emptyMessage = category === 'bulk' && !list.some(isBulk)
    ? 'No packs over 5 kg are currently listed.'
    : 'No snacks match these filters.';
  $('#products').innerHTML = results.length ? results.slice(0, shown).map(productCard).join('') :
    '<div class="empty"><p>' + emptyMessage + '</p><button class="button button-outline" data-action="reset">Clear filters</button></div>';
  $('#more-wrap').hidden = shown >= results.length;
}
function changeCategory(next, clear = false) {
  category = next;
  shown = 12;
  if (clear) {
    $('#search').value = '';
    $('#price').value = '';
    $('#in-stock').checked = false;
  }
  for (const chip of document.querySelectorAll('.chip')) {
    chip.setAttribute('aria-pressed', String(chip.dataset.category === category));
  }
  renderProducts();
}
function focusCatalogSearch() {
  if (!catalogSearch) {
    location.assign('./?focus=search');
    return;
  }
  $('#catalog').scrollIntoView();
  catalogSearch.focus({preventScroll:true});
}
function renderCounts() {
  $('#bag-count').textContent = Object.values(bag).reduce((sum, count) => sum + count, 0);
  $('#wishlist-count').textContent = wishlist.size;
  $('#wishlist-count').hidden = !wishlist.size;
}
function announce(message) {
  const toast = $('#toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2800);
}
function setQuantity(item, count) {
  if (!item?.available) return;
  if (count <= 0) delete bag[item.id];
  else bag[item.id] = Math.min(maxQuantity, count);
  saveStorage('bag', bag);
  renderCounts();
}
function add(item, count) {
  if (!item?.available) return;
  const before = bag[item.id] ?? 0;
  setQuantity(item, before + count);
  announce(bag[item.id] > before ? item.name + ' added to your bag.' : 'Your bag already has the maximum quantity for this listing.');
}
function showPanel(next, title, content, drawer = false, preserveFocus = false) {
  const isOpen = panel.open;
  const current = panel.contains(document.activeElement) ? document.activeElement.dataset : null;
  if (!isOpen) lastControl = document.activeElement;
  mode = next;
  panel.classList.toggle('drawer', drawer);
  panel.innerHTML = '<div class="panel-header"><h2 id="panel-title">' + title +
    '</h2><button class="icon-button" data-action="close" aria-label="Close dialog">' + icon('close') +
    '</button></div><div class="panel-body">' + content + '</div>';
  if (!isOpen) panel.showModal();
  if (preserveFocus && current?.action) {
    const replacement = [...panel.querySelectorAll('button')].find(button => !button.disabled &&
      button.dataset.action === current.action && button.dataset.id === current.id && button.dataset.index === current.index);
    if (replacement) { replacement.focus({preventScroll:true}); return; }
  }
  panel.querySelector('[data-action="close"]').focus({preventScroll:true});
}
function stepper(value, itemId = '') {
  const prefix = itemId ? 'cart-' : 'detail-';
  return '<div class="stepper" aria-label="Quantity"><button data-action="' + prefix + 'less" data-id="' + itemId + '" aria-label="Decrease quantity"' +
    (value <= 1 ? ' disabled' : '') + '>' + icon('minus') + '</button><output>' + value + '</output><button data-action="' +
    prefix + 'more" data-id="' + itemId + '" aria-label="Increase quantity"' + (value >= maxQuantity ? ' disabled' : '') + '>' + icon('plus') + '</button></div>';
}
function showDetail(item, preserveFocus = false) {
  if (!item) return;
  if (item !== detail) {
    detail = item;
    photoIndex = 0;
    quantity = 1;
  }
  const thumbs = item.images.length > 1 ? '<div class="thumbs" aria-label="Product photos">' + item.images.map((_, index) =>
    '<button data-action="photo" data-index="' + index + '" aria-label="Photo ' + (index + 1) + '" aria-pressed="' +
    (index === photoIndex) + '">' + image(item, index, '', 'loading="lazy"') + '</button>').join('') + '</div>' : '';
  const gallery = item.images.length
    ? '<button class="gallery-main" data-action="zoom" aria-label="Enlarge product photo">' + image(item, photoIndex) + '</button>' + thumbs
    : '<div class="gallery-main"><span class="placeholder">Photo unavailable</span></div>';
  const actions = item.available ? '<div class="detail-controls">' + stepper(quantity) +
    '<button class="button button-outline" data-action="detail-add" data-id="' + item.id + '">Add to bag</button>' + wishButton(item) +
    '</div><div class="checkout-link">' + buyNow(item) + '<span>Complete your purchase on Daraz.</span></div>' : '';
  const related = list.filter(other => other.id !== item.id && other.category === item.category && other.available).slice(0, 3);
  showPanel('detail', 'Product details', '<div class="detail-layout"><div>' + gallery + '</div><div class="detail-copy">' +
    '<p class="card-meta"><span>' + escape(item.weight) + '</span>' + stock(item) + '</p><h3>' + escape(item.name) + '</h3><span class="price">' +
    money(item.price) + '</span><p>' + categories[item.category] + ' from the Agraj Food catalog.</p>' + actions +
    '<p class="detail-note">Check the package label or Daraz listing for ingredients, allergens, storage instructions, and delivery details.</p>' +
    '<button class="text-button" data-action="share" data-id="' + item.id + '">Share product</button></div></div>' + (related.length ?
      '<div class="related"><h3>More in ' + categories[item.category] + '</h3>' + related.map(other =>
        '<button class="text-button" data-action="detail" data-id="' + other.id + '">' + escape(other.name) + '</button>').join('') + '</div>' : ''),
    false, preserveFocus);
}
function emptyPanel(message) {
  return '<div class="empty"><p>' + message + '</p><button class="button button-wine" data-action="browse">Browse snacks</button></div>';
}
function cartRows(checkout) {
  return Object.entries(bag).map(([id, count]) => {
    const item = byId.get(id);
    return '<div class="line-item">' + image(item, 0, '', 'class="line-photo"') +
      '<div><strong>' + escape(item.name) + '</strong><small>' + escape(item.weight) + '</small>' +
      (checkout ? '<small>Desired quantity: ' + count + '</small><a class="button button-outline" href="' + daraz(item) +
        '" target="_blank" rel="noopener noreferrer">Open on Daraz</a>' : stepper(count, id) +
        ' <button class="text-button remove" data-action="remove" data-id="' + id + '">Remove</button>') +
      '</div><span class="price">' + money(item.price * count) + '</span></div>';
  }).join('');
}
function showCart(checkout = false, preserveFocus = false) {
  const rows = cartRows(checkout);
  const subtotal = Object.entries(bag).reduce((sum, [id, count]) => sum + byId.get(id).price * count, 0);
  const summary = '<div class="bag-summary"><div class="bag-total"><span>Estimated subtotal</span><span>' + money(subtotal) +
    '</span></div><p>' + (checkout ? 'Open each listing and set the quantity in your Daraz cart. Daraz confirms the final price, availability, payment options, and shipping.' :
      'Delivery charges and the final total are confirmed on Daraz.') + '</p>' +
    (checkout ? '<button class="button button-outline" data-action="cart">Back to bag</button>' :
      '<button class="button button-wine" data-action="checkout">Continue to Daraz</button>') + '</div>';
  showPanel(checkout ? 'checkout' : 'cart', checkout ? 'Checkout on Daraz' : 'Your bag',
    rows ? rows + summary : emptyPanel('Your bag is empty.'), true, preserveFocus);
}
function showWishlist(preserveFocus = false) {
  const rows = [...wishlist].map(id => {
    const item = byId.get(id);
    return '<div class="line-item">' + image(item, 0, '', 'class="line-photo"') +
      '<div><button class="text-button" data-action="detail" data-id="' + id + '">' + escape(item.name) +
      '</button><small>' + escape(item.weight) + '</small><button class="text-button remove" data-action="favorite" data-id="' + id +
      '">Remove</button></div><span class="price">' + money(item.price) + '</span></div>';
  }).join('');
  showPanel('wishlist', 'Your wishlist', rows || emptyPanel('Save a snack to come back to it later.'), true, preserveFocus);
}
function updateWishlist(item) {
  if (wishlist.has(item.id)) wishlist.delete(item.id);
  else wishlist.add(item.id);
  saveStorage('favorites', [...wishlist]);
  renderCounts();
  for (const button of document.querySelectorAll('.favorite[data-id="' + item.id + '"]')) {
    button.setAttribute('aria-pressed', String(wishlist.has(item.id)));
  }
  if (mode === 'wishlist') showWishlist(true);
  else announce(wishlist.has(item.id) ? 'Saved to your wishlist.' : 'Removed from your wishlist.');
}

document.addEventListener('error', event => {
  const img = event.target;
  if (!(img instanceof HTMLImageElement) || !img.closest('.card-photo, .gallery-main, .thumbs, .line-item')) return;
  const fallback = document.createElement('span');
  fallback.className = 'placeholder';
  fallback.textContent = img.closest('.thumbs, .line-item') ? '—' : 'Photo unavailable';
  img.replaceWith(fallback);
}, true);
panel.addEventListener('click', event => {
  if (event.target !== panel) return;
  const box = panel.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) panel.close();
});
panel.addEventListener('close', () => {
  mode = '';
  if (lastControl?.isConnected) lastControl.focus({preventScroll:true});
});
document.addEventListener('click', async event => {
  const shopLink = event.target.closest('[data-shop]');
  if (shopLink) changeCategory(shopLink.dataset.shop, true);
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const {action, id, index} = button.dataset;
  const item = byId.get(id);
  switch (action) {
    case 'search':
      focusCatalogSearch();
      break;
    case 'category': changeCategory(button.dataset.category); break;
    case 'reset': changeCategory('all', true); $('#search').focus(); break;
    case 'more': {
      const firstNew = shown;
      shown += 12;
      renderProducts();
      $('#products').children[firstNew]?.querySelector('button')?.focus({preventScroll:true});
      break;
    }
    case 'detail': showDetail(item); break;
    case 'close':
      if (mode === 'zoom') showDetail(detail);
      else panel.close();
      break;
    case 'browse':
      panel.close();
      if (catalogSearch) $('#catalog').scrollIntoView();
      else location.assign('./#catalog');
      break;
    case 'photo': photoIndex = Number(index); showDetail(detail, true); break;
    case 'zoom':
      showPanel('zoom', 'Product photo', image(detail, photoIndex, detail.name, 'class="zoomed"'));
      break;
    case 'detail-less': quantity = Math.max(1, quantity - 1); showDetail(detail, true); break;
    case 'detail-more': quantity = Math.min(maxQuantity, quantity + 1); showDetail(detail, true); break;
    case 'add': add(item, 1); break;
    case 'detail-add': add(item, quantity); showCart(); break;
    case 'cart': showCart(); break;
    case 'checkout': showCart(true); break;
    case 'cart-less': setQuantity(item, bag[id] - 1); showCart(false, true); break;
    case 'cart-more': setQuantity(item, bag[id] + 1); showCart(false, true); break;
    case 'remove': setQuantity(item, 0); showCart(false, true); break;
    case 'favorite': if (item) updateWishlist(item); break;
    case 'wishlist': showWishlist(); break;
    case 'share': {
      const url = new URL('./', location.href);
      url.searchParams.set('product', item.id);
      try {
        if (navigator.share) await navigator.share({title:item.name, url:url.href});
        else { await navigator.clipboard.writeText(url.href); announce('Product link copied.'); }
      } catch (error) {
        if (error.name !== 'AbortError') {
          const input = document.createElement('input');
          input.setAttribute('aria-label', 'Link to this product');
          input.readOnly = true;
          input.value = url.href;
          button.replaceWith(input);
          input.select();
        }
      }
      break;
    }
  }
});
if (catalogSearch) {
  const requestedCategory = pageParams.get('category');
  if (Object.hasOwn(categories, requestedCategory)) category = requestedCategory;
  for (const control of ['#search', '#price', '#sort', '#in-stock']) {
    $(control).addEventListener(control === '#search' ? 'input' : 'change', () => { shown = 12; renderProducts(); });
  }
  renderCategories();
  renderProducts();
  if (pageParams.get('focus') === 'search') focusCatalogSearch();
  const sharedItem = byId.get(pageParams.get('product'));
  if (sharedItem) showDetail(sharedItem);
}
renderCounts();
