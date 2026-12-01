'use strict';
globalThis.mountNudoStore = function (storeRoot, api, navigation, signal, draw) {
const listen = (target, event, callback, capture = false) => target.addEventListener(event, callback, { capture, signal });
listen(document, 'error', event => {
  if (event.target?.classList?.contains('product-render')) {
    event.target.remove();
  }
}, true);
return (async () => {
let catalogState = await api.loadCatalog();
const catalogNotice = storeRoot.querySelector('#catalog-status');
catalogNotice.textContent = catalogState === 'error' ? 'No se pudo conectar con el catálogo.' : catalogState === 'empty' ? 'El catálogo de la base de datos está vacío.' : 'Catálogo conectado a la API.';
// Controlador: coordina estado, eventos y navegaci?n.
const { products, categories, priceRanges, sortOptions, collections, collectionProducts, relatedProducts, normalizeSearch, filteredProducts, total, availableStock, maxQuantity, deliveryFee, passesLuhn } = globalThis.NudoModel;
const { money, escapeHTML, icon, categoryIcon } = globalThis.NudoView;

const listingOptions = { categories, priceRanges, sortOptions };
const filterFields = (prefix, state) => NudoListing.filterFields(prefix, state, listingOptions, escapeHTML);
const listingStateFrom = NudoListing.stateFrom;
const app = storeRoot.querySelector('#app');
const status = storeRoot.querySelector('#status');
const cartFeedback = storeRoot.querySelector('#cart-feedback');
const cartCount = storeRoot.querySelector('#cart-count');
let cartFeedbackTimer;
// Datos vendorizados el 2026-10-05: mapa proporcionado de libphonenumber-js 1.12.6.
// Solo metadatos; sin librería ni consultas de red en ejecución.
const dialRegions = {
1:'US AG AI AS BB BM BS CA DM DO GD GU JM KN KY LC MP MS PR SX TC TT VC VG VI',7:'RU KZ',20:'EG',27:'ZA',30:'GR',31:'NL',32:'BE',33:'FR',34:'ES',36:'HU',39:'IT VA',40:'RO',41:'CH',43:'AT',44:'GB GG IM JE',45:'DK',46:'SE',47:'NO SJ',48:'PL',49:'DE',51:'PE',52:'MX',53:'CU',54:'AR',55:'BR',56:'CL',57:'CO',58:'VE',60:'MY',61:'AU CC CX',62:'ID',63:'PH',64:'NZ',65:'SG',66:'TH',81:'JP',82:'KR',84:'VN',86:'CN',90:'TR',91:'IN',92:'PK',93:'AF',94:'LK',95:'MM',98:'IR',211:'SS',212:'MA EH',213:'DZ',216:'TN',218:'LY',220:'GM',221:'SN',222:'MR',223:'ML',224:'GN',225:'CI',226:'BF',227:'NE',228:'TG',229:'BJ',230:'MU',231:'LR',232:'SL',233:'GH',234:'NG',235:'TD',236:'CF',237:'CM',238:'CV',239:'ST',240:'GQ',241:'GA',242:'CG',243:'CD',244:'AO',245:'GW',246:'IO',247:'AC',248:'SC',249:'SD',250:'RW',251:'ET',252:'SO',253:'DJ',254:'KE',255:'TZ',256:'UG',257:'BI',258:'MZ',260:'ZM',261:'MG',262:'RE YT',263:'ZW',264:'NA',265:'MW',266:'LS',267:'BW',268:'SZ',269:'KM',290:'SH TA',291:'ER',297:'AW',298:'FO',299:'GL',350:'GI',351:'PT',352:'LU',353:'IE',354:'IS',355:'AL',356:'MT',357:'CY',358:'FI AX',359:'BG',370:'LT',371:'LV',372:'EE',373:'MD',374:'AM',375:'BY',376:'AD',377:'MC',378:'SM',380:'UA',381:'RS',382:'ME',383:'XK',385:'HR',386:'SI',387:'BA',389:'MK',420:'CZ',421:'SK',423:'LI',500:'FK',501:'BZ',502:'GT',503:'SV',504:'HN',505:'NI',506:'CR',507:'PA',508:'PM',509:'HT',590:'GP BL MF',591:'BO',592:'GY',593:'EC',594:'GF',595:'PY',596:'MQ',597:'SR',598:'UY',599:'CW BQ',670:'TL',672:'NF',673:'BN',674:'NR',675:'PG',676:'TO',677:'SB',678:'VU',679:'FJ',680:'PW',681:'WF',682:'CK',683:'NU',685:'WS',686:'KI',687:'NC',688:'TV',689:'PF',690:'TK',691:'FM',692:'MH',850:'KP',852:'HK',853:'MO',855:'KH',856:'LA',880:'BD',886:'TW',960:'MV',961:'LB',962:'JO',963:'SY',964:'IQ',965:'KW',966:'SA',967:'YE',968:'OM',970:'PS',971:'AE',972:'IL',973:'BH',974:'QA',975:'BT',976:'MN',977:'NP',992:'TJ',993:'TM',994:'AZ',995:'GE',996:'KG',998:'UZ'
};
const dialCodes = Object.fromEntries(Object.entries(dialRegions).flatMap(([dial, regions]) => regions.split(' ').map(iso => [iso, dial])));
let regionNames;
try { regionNames = new Intl.DisplayNames(['es'], { type: 'region' }); } catch { /* Fallback ISO. */ }
const phoneCountries = Object.keys(dialCodes).map(iso => {
  let name = iso;
  try { name = regionNames?.of(iso) || iso; } catch { /* Fallback ISO. */ }
  return { iso, name };
}).sort((a, b) => a.name.localeCompare(b.name, 'es'));
let phonePicker = null;
let phonePickerMode = '';
let phonePickerResizeTimer;
function countryFlag(iso) {
  return /^[A-Z]{2}$/.test(iso) && !['XK', 'AC', 'TA'].includes(iso) ? String.fromCodePoint(...[...iso].map(char => 0x1F1E6 + char.charCodeAt(0) - 65)) : '🌐';
}
const phoneMaxLength = iso => iso === 'EC' ? 9 : 15 - (dialCodes[iso] || '').length;
const normalizeMobile = (value, iso, maxLength) => {
  const digits = value.replace(/[^0-9]/g, '');
  return (iso === 'EC' ? digits.replace(/^0/, '') : digits).slice(0, maxLength);
};
const nameFields = ['firstName', 'firstSurname'];
function shippingError(input, form) {
  const value = input.value;
  if (input.required && !value) return 'Completa este campo.';
  if (nameFields.includes(input.name) && value && (!/^[\p{L}\p{M} '\u2019-]+$/u.test(value) || (value.match(/\p{L}/gu) || []).length < 2)) return 'Escribe al menos dos letras; usa solo letras, espacios, guiones o apóstrofes.';
  if (input.name === 'phoneCountry' && !Object.hasOwn(dialCodes, value)) return 'Selecciona un país del listado.';
  if (input.name === 'mobile' && value) {
    const iso = form.elements.phoneCountry.value;
    if (!/^[0-9]+$/.test(value) || !dialCodes[iso] || value.length > phoneMaxLength(iso)) return 'Usa solo dígitos; el prefijo y el celular juntos admiten hasta 15 dígitos.';
    if (iso === 'EC' && !/^9[0-9]{8}$/.test(value)) return 'Para Ecuador escribe 9 dígitos empezando en 9, sin cero inicial; el prefijo +593 ya está seleccionado.';
  }
  if (input.name === 'email' && !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value)) return 'Escribe un correo con usuario, @ y dominio con punto, por ejemplo: persona@ejemplo.com, sin espacios.';
  if (!input.validity.valid) return 'Revisa este campo.';
  return '';
}
function destinationError(input) {
  if (input.name === 'postal') {
    return /^[0-9]{6}$/.test(input.value) ? '' : 'Escribe un código postal de seis dígitos.';
  }
  if (input.required && !input.value.trim()) return 'Completa este campo para el envío a casa.';
  return input.validity.valid ? '' : 'Revisa este campo.';
}
function setFieldError(input, message) {
  const error = storeRoot.querySelector('#error-' + input.name);
  if (error) error.textContent = message;
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
  const formError = input.form?.querySelector('#form-error');
  if (formError && !input.form.querySelector('[aria-invalid="true"]')) formError.textContent = '';
}

const cartLoad = globalThis.NudoCartRepository.load();
let cart = cartLoad.items;
let shipping = {};
let shippingReady = false;
const emptyPayment = () => ({ method: 'local', delivery: 'home', destination: { city: '', address: '', complement: '', postal: '' } });
let payment = emptyPayment();
let order = null;
let pendingOrderReference = null;
let storageWarning = cartLoad.unavailable;
let cartConfirmationAction = null;

const cartConfirmDialog = storeRoot.querySelector('#cart-confirm-dialog');
const cartConfirmTitle = storeRoot.querySelector('#cart-confirm-title');
const cartConfirmMessage = storeRoot.querySelector('#cart-confirm-message');
const cartConfirmAccept = storeRoot.querySelector('#cart-confirm-accept');

function requestCartConfirmation(title, message, actionLabel, action) {
  cartConfirmTitle.textContent = title;
  cartConfirmMessage.textContent = message;
  cartConfirmAccept.textContent = actionLabel;
  cartConfirmationAction = action;
  cartConfirmDialog.showModal();
}
function updateCartAfterRemoval(message) {
  shippingReady = false;
  order = null;
  pendingOrderReference = null;
  if (!cart.length) { shipping = {}; payment = emptyPayment(); }
  saveCart();
  render({ keepPosition: true });
  (app.querySelector('[data-empty-cart]') || app.querySelector('h1')).focus({ preventScroll: true });
  announce(`${message} Total del carrito: ${money(total(cart))}.`);
}
listen(cartConfirmAccept, 'click', () => {
  const action = cartConfirmationAction;
  cartConfirmationAction = null;
  cartConfirmDialog.close();
  action?.();
});
listen(storeRoot.querySelector('#cart-confirm-cancel'), 'click', () => {
  cartConfirmationAction = null;
  cartConfirmDialog.close();
});
listen(cartConfirmDialog, 'close', () => { cartConfirmationAction = null; });

function saveCart() {
  storageWarning = !globalThis.NudoCartRepository.save(cart);
}
function syncCartStock() {
  let adjusted = false;
  cart = cart.flatMap(item => {
    const product = products.find(candidate => candidate.id === item.product.id);
    const maximum = product ? maxQuantity(product) : 0;
    if (!maximum) { adjusted = true; return []; }
    const quantity = Math.min(item.quantity, maximum);
    if (quantity !== item.quantity || product !== item.product) adjusted = true;
    return [{ product, quantity }];
  });
  if (adjusted) saveCart();
  return adjusted;
}
if (catalogState === 'api' && syncCartStock()) catalogNotice.textContent += ' El carrito se ajustó al stock disponible.';
function announce(message) { status.textContent = message + (storageWarning ? ' El navegador no permite guardar el carrito; se conservará solo durante esta sesión.' : ''); }
function updateCartCount() {
  cartCount.textContent = cart.reduce((sum, item) => sum + item.quantity, 0);
}
function showCartFeedback(message) {
  announce(message);
  cartFeedback.textContent = message;
  cartFeedback.hidden = false;
  window.clearTimeout(cartFeedbackTimer);
  cartFeedbackTimer = window.setTimeout(() => { cartFeedback.hidden = true; }, 3200);
}
function replaceRoute(route) { navigation.go(route, true); }

const currentFulfillment = () => payment.method === 'local' ? 'local-pickup' : payment.delivery === 'home' ? 'online-home' : 'online-pickup';
const fulfillmentLabel = value => ({
  'local-pickup': 'Retiro en 12 de Octubre y Veintimilla.',
  'online-home': 'Entrega a domicilio en Ecuador.',
  'online-pickup': 'Retiro en 12 de Octubre y Veintimilla.'
})[value];
function drawPayment() {
  const iso = shipping.phoneCountry;
  const fulfillment = currentFulfillment();
  draw({ type: 'payment', items: cart, buyer: shipping, flag: countryFlag(iso),
    country: phoneCountries.find(country => country.iso === iso)?.name || iso, prefix: dialCodes[iso],
    method: payment.method, delivery: payment.delivery, destination: payment.destination,
    fulfillment: fulfillmentLabel(fulfillment), fee: deliveryFee(fulfillment) });
}
function cardError(input) {
  if (input.name === 'cardNumber') {
    const value = input.value.trim();
    if (!/^[0-9]+(?:[ -][0-9]+)*$/.test(value)) return 'El número de tarjeta no es válido.';
    const digits = value.replace(/[ -]/g, '');
    if (digits.length < 12 || digits.length > 19 || !passesLuhn(digits)) return 'El número de tarjeta no es válido.';
  }
  if (input.name === 'expiry') {
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(input.value)) return 'Escribe un mes válido en formato MM/AA.';
  }
  if (input.name === 'cvv' && !/^\d{3,4}$/.test(input.value)) return 'Escribe el código de seguridad de 3 o 4 dígitos.';
  return '';
}
function formatExpiry(input) {
  let digits = input.value.replace(/\D/g, '').slice(0, 4);
  if (digits[0] > '1') digits = digits.slice(1);
  if (digits.length > 1) {
    const month = Number(digits.slice(0, 2));
    if (month < 1 || month > 12) digits = digits[0];
  }
  input.value = digits.length > 2 ? digits.slice(0, 2) + '/' + digits.slice(2) : digits;
}
function formatCardNumber(input) {
  const startDigits = input.value.slice(0, input.selectionStart).replace(/\D/g, '').length;
  const endDigits = input.value.slice(0, input.selectionEnd).replace(/\D/g, '').length;
  const digits = input.value.replace(/\D/g, '').slice(0, 19);
  input.value = digits.replace(/(.{4})/g, '$1 ').trim();
  const caretPosition = digitCount => digitCount + Math.floor(Math.max(0, digitCount - 1) / 4);
  input.setSelectionRange(caretPosition(startDigits), caretPosition(endDigits));
}
function createVerificationCode() {
  if (!window.crypto?.getRandomValues) throw new Error('No está disponible un generador seguro para el código del pedido.');
  const bytes = window.crypto.getRandomValues(new Uint8Array(8));
  const value = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  return 'NUDO-' + value.match(/.{4}/g).join('-');
}
function updateCountryFlag() {
  if (phonePicker) return;
  const iso = storeRoot.querySelector('#shipping-phoneCountry')?.value;
  if (!iso) return;
  const host = storeRoot.querySelector('#shipping-phoneCountry-flag');
  const img = document.createElement('img');
  img.width = 24; img.height = 18; img.loading = 'eager'; img.referrerPolicy = 'no-referrer';
  img.alt = 'Bandera de ' + phoneCountries.find(country => country.iso === iso).name;
  img.onerror = () => { host.textContent = countryFlag(iso); host.setAttribute('role', 'img'); host.setAttribute('aria-label', img.alt); };
  host.removeAttribute('role'); host.removeAttribute('aria-label');
  img.src = `https://flagcdn.com/w40/${iso.toLowerCase()}.png`;
  host.replaceChildren(img);
  storeRoot.querySelector('#phone-prefix').textContent = '+' + dialCodes[iso];
}
function initializePhonePicker() {
  const countrySelect = storeRoot.querySelector('#shipping-phoneCountry');
  const mobile = storeRoot.querySelector('#shipping-mobile');
  if (!countrySelect || !mobile || !window.intlTelInput) {
    updateCountryFlag();
    return;
  }
  phonePickerMode = window.matchMedia('(max-width: 700px)').matches ? 'FULLSCREEN' : 'DROPDOWN';
  phonePicker = window.intlTelInput(mobile, {
    initialCountry: countrySelect.value.toLowerCase(),
    separateDialCode: true,
    countrySearch: true,
    showFlags: true,
    countrySelectorMode: phonePickerMode,
    formatAsYouType: false,
    countryNameLocale: 'es',
    i18n: {
      ...Object.fromEntries(phoneCountries.map(({ iso, name }) => [iso.toLowerCase(), name])),
      selectedCountryAriaLabel: 'Cambiar país del número telefónico; seleccionado ${countryName} (${dialCode})',
      noCountrySelected: 'Seleccionar país del número telefónico',
      countryListAriaLabel: 'Lista de países',
      searchPlaceholder: 'Buscar país o prefijo',
      clearSearchAriaLabel: 'Limpiar búsqueda',
      zeroSearchResults: 'No se encontraron países',
      oneSearchResult: '1 país encontrado',
      multipleSearchResults: '${count} países encontrados'
    },
    uiTranslations: {
      selectedCountryAriaLabel: 'Cambiar país del número telefónico; seleccionado ${countryName} (${dialCode})',
      noCountrySelected: 'Seleccionar país del número telefónico',
      countryListAriaLabel: 'Lista de países',
      searchPlaceholder: 'Buscar país o prefijo',
      clearSearchAriaLabel: 'Limpiar búsqueda',
      closeCountrySelectorAriaLabel: 'Cerrar',
      searchEmptyState: 'No se encontraron países',
      searchSummaryAria: count => count === 0 ? 'No se encontraron países' : count === 1 ? '1 país encontrado' : `${count} países encontrados`
    }
  });
  mobile.form.classList.add('has-phone-picker');
  mobile.addEventListener('countrychange', () => {
    const iso = phonePicker.getSelectedCountryData().iso2.toUpperCase();
    if (!Object.hasOwn(dialCodes, iso)) return;
    const countryChanged = countrySelect.value !== iso;
    countrySelect.value = iso;
    shipping.phoneCountry = iso;
    if (countryChanged) shippingReady = false;
    mobile.maxLength = phoneMaxLength(iso);
    mobile.value = normalizeMobile(mobile.value, iso, mobile.maxLength);
    if (mobile.value || mobile.hasAttribute('aria-invalid')) setFieldError(mobile, shippingError(mobile, mobile.form));
  });
}
function adaptPhonePickerToViewport() {
  if (!phonePicker) return;
  const mode = window.matchMedia('(max-width: 700px)').matches ? 'FULLSCREEN' : 'DROPDOWN';
  if (mode === phonePickerMode) return;
  const mobile = storeRoot.querySelector('#shipping-mobile');
  if (!mobile) return;
  const hadFocus = document.activeElement === mobile;
  phonePicker.destroy();
  phonePicker = null;
  phonePickerMode = '';
  mobile.form.classList.remove('has-phone-picker');
  initializePhonePicker();
  if (hadFocus) mobile.focus({ preventScroll: true });
}
listen(window, 'resize', () => {
  window.clearTimeout(phonePickerResizeTimer);
  phonePickerResizeTimer = window.setTimeout(adaptPhonePickerToViewport, 120);
});
function editPayment(event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement) || input.form?.id !== 'payment-form') return;
  if (input.type === 'radio' && ['method', 'delivery'].includes(input.name)) {
    if (event.type !== 'change') return;
    payment[input.name] = input.value;
    const choice = { name: input.name, value: input.value };
    drawPayment();
    app.querySelector('input[name="' + CSS.escape(choice.name) + '"][value="' + CSS.escape(choice.value) + '"]')?.focus({ preventScroll: true });
    announce(fulfillmentLabel(currentFulfillment()) + (currentFulfillment() === 'online-home' ? ' Envío: ' + money(deliveryFee(currentFulfillment())) + '. Completa el destino.' : ' No se requiere dirección ni código postal.'));
  } else {
    if (Object.hasOwn(payment.destination, input.name)) payment.destination[input.name] = input.value;
    if (input.name === 'cardNumber') formatCardNumber(input);
    if (input.name === 'expiry') formatExpiry(input);
    if (input.name === 'cvv') input.value = input.value.replace(/[^0-9]/g, '').slice(0, 4);
    const error = Object.hasOwn(payment.destination, input.name)
      ? destinationError(input)
      : cardError(input);
    setFieldError(input, error);
  }
}

function render(options = {}) {
  phonePicker?.destroy();
  phonePicker = null;
  phonePickerMode = '';
  const [route, routeQuery = ''] = (navigation.current() || 'inicio').split('?');
  const routeParams = new URLSearchParams(routeQuery);
  const product = products.find(item => route === 'detalle/' + item.id);
  const searchMatch = /^buscar\/(.+)$/.exec(route);
  let searchQuery = '';
  if (searchMatch) {
    try { searchQuery = decodeURIComponent(searchMatch[1]).trim(); }
    catch { return replaceRoute('productos'); }
  }
  const isSearch = Boolean(searchMatch);
  const categoryMatch = /^productos\/(0|[1-9]\d*)$/.exec(route);
  const categoryIndex = categoryMatch && Number(categoryMatch[1]) < categories.length ? Number(categoryMatch[1]) : -1;
  const collection = collections.find(item => route === 'productos/coleccion-' + item.id);
  const categoryParam = categories.includes(routeParams.get('categoria')) ? routeParams.get('categoria') : '';
  const listingState = {
    category: categoryParam || (categoryIndex >= 0 ? categories[categoryIndex] : ''),
    price: priceRanges.some(range => range.value === routeParams.get('precio')) ? routeParams.get('precio') : 'all',
    sort: sortOptions.some(option => option.value === routeParams.get('orden')) ? routeParams.get('orden') : 'list'
  };
  const isCatalog = route === 'productos' || categoryIndex >= 0 || Boolean(collection);
  if (!['inicio', 'carrito', 'envio', 'pago', 'confirmacion'].includes(route) && !isCatalog && !product && !isSearch) return replaceRoute('productos');
  if ((route === 'envio' || route === 'pago') && !cart.length) return replaceRoute('carrito');
  if (route === 'pago' && !shippingReady) return replaceRoute('envio');
  if (route === 'confirmacion' && !order) return replaceRoute('carrito');
  updateCartCount();
  storeRoot.querySelector('#site-search-input').value = isSearch ? searchQuery : '';
  storeRoot.querySelector('#search-filter-options').innerHTML = filterFields('search', listingState);
  storeRoot.querySelectorAll('nav a').forEach(link => {
    const active = link.hash === '#' + route || ((product || isCatalog || isSearch) && link.hash === '#productos');
    if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });
  draw();
  const section = (title, id, items, preview) => ({ title, id, items, preview, categoryIndex: categories.indexOf(title) });
  const screenOptions = { categories, prices: priceRanges, sorts: sortOptions, filters: listingState };
  if (route === 'inicio') {
    draw({ type: 'home', featured: products.slice(0, 2), sections: categories.map((category, index) =>
      section(category, 'home-category-' + index, products.filter(item => item.category === category), true)) });
  } else if (isSearch) {
    const results = filteredProducts(products, listingState, searchQuery);
    draw({ ...screenOptions, type: 'search', title: 'Resultados para “' + searchQuery + '”', sections: results.length ? [section('', 'search-results', results, false)] : [],
      empty: !results.length, hasFilters: Boolean(listingState.category || listingState.price !== 'all' || listingState.sort !== 'list') });
  } else if (isCatalog) {
    const selected = categoryIndex < 0 ? listingState.category || null : categories[categoryIndex];
    const results = filteredProducts(collection ? collectionProducts(collection) : products, listingState);
    const previews = categories.map((category, index) => section(category, 'category-' + index, products.filter(item => item.category === category), true));
    let sections = [];
    let other;
    if (collection) {
      if (results.length) sections = [section(collection.title, 'collection-' + collection.id, results, false)];
    } else if (selected && !routeQuery) {
      sections = [section(selected, 'category-' + categoryIndex, results, false)];
      other = previews.filter(category => category.title !== selected);
    } else if (!selected && !routeQuery) {
      sections = previews;
    } else if (results.length) {
      sections = [section(listingState.category || 'Productos', 'filtered-products', results, false)];
    }
    const description = collection ? collection.description : selected
      ? 'Descubre toda la colección de ' + selected.toLowerCase() + ' y encuentra tus esenciales.'
      : 'Cabello, estilo y cuidado personal. Elige lo que acompaña tu rutina.';
    draw({ ...screenOptions, type: 'catalog', title: collection?.title || selected || 'Tu próxima rutina.', description, sections, other, empty: !sections.length });
  } else if (product) {
    draw({ type: 'detail', product, related: relatedProducts(product) });
  } else if (route === 'carrito') {
    draw({ type: 'cart', items: cart });
  } else if (route === 'envio') {
    const iso = shipping.phoneCountry || 'EC';
    draw({ type: 'contact', items: cart, buyer: shipping, countries: phoneCountries, iso,
      flag: countryFlag(iso), prefix: dialCodes[iso], maximum: phoneMaxLength(iso) });
  } else if (route === 'pago') {
    drawPayment();
  } else if (route === 'confirmacion') {
    const ticketTitle = order.paymentMethod === 'local' ? 'Ticket de pago' : order.fulfillment === 'online-home' ? 'Ticket de envío' : 'Ticket de retiro';
    const paymentStatus = order.paymentMethod === 'local' ? 'Pago pendiente en el local.' : 'Pago en línea simulado; no se ha realizado ningún cobro.';
    const iso = order.buyer.phoneCountry;
    draw({ type: 'ticket', items: order.items, buyer: order.buyer, flag: countryFlag(iso),
      country: phoneCountries.find(country => country.iso === iso)?.name || iso, prefix: dialCodes[iso],
      title: ticketTitle, paymentStatus, reference: order.reference, fee: order.deliveryFee,
      fulfillment: order.paymentMethod === 'local' ? 'Punto de pago: 12 de Octubre y Veintimilla.' : fulfillmentLabel(order.fulfillment),
      destination: order.fulfillment === 'online-home' ? order.destination : undefined });
  }
  initializePhonePicker();
  document.title = app.querySelector('h1').textContent + ' | NUDO';
  if (!options.keepPosition) { app.querySelector('h1').focus({ preventScroll: true }); window.scrollTo(0, 0); }
}

listen(app, 'click', event => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (button.dataset.filter !== undefined) {
    navigation.go(button.dataset.filter === 'all' ? 'productos' : 'productos/' + button.dataset.filter);
  } else if (button.dataset.add) {
    const product = products.find(item => item.id === button.dataset.add);
    if (!product) return;
    const existing = cart.find(item => item.product.id === product.id);
    if (catalogState !== 'api') { announce('No se puede confirmar el stock mientras el catálogo no esté conectado.'); return; }
    if (availableStock(product) < 1) { announce('Este producto está agotado.'); return; }
    if (existing && existing.quantity >= maxQuantity(product)) { announce(`Stock máximo disponible: ${maxQuantity(product)} unidades.`); return; }
    order = null;
    pendingOrderReference = null;
    shippingReady = false;
    if (existing) existing.quantity += 1; else cart.push({ product, quantity: 1 });
    saveCart();
    updateCartCount();
    showCartFeedback(`${product.name} agregado al carrito. ${cart.reduce((sum, item) => sum + item.quantity, 0)} artículos en tu carrito.`);
    const originalContent = button.innerHTML;
    button.innerHTML = `${icon('check')}<span>Agregado</span>`;
    button.classList.add('added-feedback');
    window.setTimeout(() => {
      if (!button.isConnected) return;
      button.innerHTML = originalContent;
      button.classList.remove('added-feedback');
    }, 1800);
  } else if (button.dataset.change) {
    const id = button.dataset.id;
    const item = cart.find(entry => entry.product.id === id);
    if (!item) return;
    const change = button.dataset.change;
    item.quantity = Math.min(maxQuantity(item.product), Math.max(1, item.quantity + Number(change)));
    shippingReady = false;
    order = null;
    pendingOrderReference = null;
    saveCart();
    render({ keepPosition: true });
    const next = [...app.querySelectorAll('button')].find(candidate => candidate.dataset.id === id && candidate.dataset.change === change && !candidate.disabled)
      || [...app.querySelectorAll('button')].find(candidate => candidate.dataset.id === id && !candidate.disabled)
      || app.querySelector('.cart-row button:not(:disabled)') || app.querySelector('h1');
    next.focus({ preventScroll: true });
    announce(`Cantidad actualizada: ${item.quantity}. Total del carrito: ${money(total(cart))}.`);
  }
});
listen(app, 'change', event => {
  const input = event.target.closest('[data-quantity]');
  if (!input) return;
  const item = cart.find(entry => entry.product.id === input.dataset.quantity);
  if (!item) return;
  const requested = Number(input.value);
  const quantity = Number.isSafeInteger(requested) ? Math.min(maxQuantity(item.product), Math.max(1, requested)) : item.quantity;
  item.quantity = quantity;
  shippingReady = false;
  order = null;
  pendingOrderReference = null;
  saveCart();
  render({ keepPosition: true });
  app.querySelector(`[data-quantity="${CSS.escape(item.product.id)}"]`)?.focus({ preventScroll: true });
  announce(`Cantidad actualizada: ${item.quantity}. Total del carrito: ${money(total(cart))}.`);
  if (quantity !== requested) announce(`Cantidad ajustada al stock disponible: ${quantity}.`);
});
listen(app, 'click', event => {
  const button = event.target.closest('[data-remove], [data-empty-cart]');
  if (!button) return;
  if (button.dataset.emptyCart !== undefined) {
    requestCartConfirmation(
      '¿Vaciar el carrito?',
      'Se eliminarán todos los productos del carrito. Esta acción no se puede deshacer.',
      'Vaciar carrito',
      () => { cart = []; updateCartAfterRemoval('Carrito vaciado.'); }
    );
    return;
  }
  const item = cart.find(entry => entry.product.id === button.dataset.remove);
  if (!item) return;
  requestCartConfirmation(
    '¿Eliminar este producto?',
    `Se quitará ${item.product.name} del carrito.`,
    'Eliminar producto',
    () => {
      cart = cart.filter(entry => entry !== item);
      pendingOrderReference = null;
      updateCartAfterRemoval(`${item.product.name} eliminado.`);
    }
  );
});
listen(cartConfirmDialog, 'cancel', () => { cartConfirmationAction = null; });

const searchToggle = storeRoot.querySelector('#search-toggle');
const searchForm = storeRoot.querySelector('#site-search');
const searchInput = storeRoot.querySelector('#site-search-input');
const searchTools = storeRoot.querySelector('#search-tools');
function closeSearch(restoreFocus = false) {
  if (searchForm.hidden) return;
  searchForm.hidden = true;
  searchToggle.setAttribute('aria-expanded', 'false');
  if (restoreFocus) searchToggle.focus();
}
listen(searchToggle, 'click', () => {
  searchForm.hidden = false;
  searchToggle.setAttribute('aria-expanded', 'true');
  searchInput.focus();
});
storeRoot.querySelector('#search-close').addEventListener('click', () => {
  closeSearch(true);
});
listen(document, 'pointerdown', event => {
  if (!searchForm.hidden && !searchTools.contains(event.target)) closeSearch();
});
listen(searchForm, 'submit', event => {
  event.preventDefault();
  const query = searchInput.value.trim();
  closeSearch();
  navigation.go(NudoListing.route(listingStateFrom(searchForm), query));
});
function resetFilters(form) {
  form.elements.category.value = '';
  form.elements.price.value = 'all';
  form.elements.sort.value = 'list';
  form.requestSubmit();
}
function applyListingFilters(form) {
  const query = form === searchForm || navigation.current().startsWith('buscar/') ? searchInput.value.trim() : '';
  navigation.go(NudoListing.route(listingStateFrom(form), query));
}
listen(searchForm, 'click', event => {
  if (event.target.closest('[data-reset-filters]')) resetFilters(searchForm);
});
listen(app, 'click', event => {
  const resetButton = event.target.closest('[data-reset-filters]');
  if (resetButton) {
    const form = navigation.current().startsWith('buscar/')
      ? searchForm
      : resetButton.closest('form') || app.querySelector('[data-listing-controls]');
    if (form) resetFilters(form);
  }
});
listen(searchForm, 'change', event => {
  if (event.target.matches('select[name="category"], select[name="price"], select[name="sort"]')) {
    applyListingFilters(searchForm);
  }
});
listen(app, 'change', event => {
  const form = event.target.closest('[data-listing-controls]');
  if (form && event.target.matches('select[name="category"], select[name="price"], select[name="sort"]')) {
    applyListingFilters(form);
  }
});
listen(app, 'submit', event => {
  const form = event.target;
  if (!form.matches('[data-listing-controls]')) return;
  event.preventDefault();
  applyListingFilters(form);
});
listen(searchForm, 'keydown', event => {
  if (event.key !== 'Escape') return;
  closeSearch(true);
});
function editShipping(event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement) || input.form?.id !== 'shipping-form') return;
  if (!['firstName', 'firstSurname', 'email', 'phoneCountry', 'mobile'].includes(input.name)) return;
  if (input.name === 'mobile') input.value = normalizeMobile(input.value, input.form.elements.phoneCountry.value, input.maxLength);
  shipping[input.name] = input.value;
  shippingReady = false;
  if (input.name === 'phoneCountry') {
    const mobile = input.form.elements.mobile;
    phonePicker?.setCountry(input.value.toLowerCase());
    updateCountryFlag();
    mobile.maxLength = phoneMaxLength(input.value);
    mobile.value = normalizeMobile(mobile.value, input.value, mobile.maxLength);
    shipping.mobile = mobile.value;
    if (mobile.value || mobile.hasAttribute('aria-invalid')) setFieldError(mobile, shippingError(mobile, input.form));
  }
  setFieldError(input, shippingError(input, input.form));
}

listen(app, 'paste', event => {
  const input = event.target;
  if (input.form?.id !== 'shipping-form' || input.name !== 'mobile') return;
  event.preventDefault();
  const pastedDigits = event.clipboardData.getData('text').replace(/[^0-9]/g, '');
  const digits = input.form.elements.phoneCountry.value === 'EC' ? pastedDigits.replace(/^0/, '') : pastedDigits;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  const available = Math.max(0, input.maxLength - (input.value.length - (end - start)));
  input.setRangeText(digits.slice(0, available), start, end, 'end');
  editShipping(event);
});
listen(app, 'input', editShipping);
listen(app, 'change', editShipping);
listen(app, 'blur', editShipping, true);
listen(app, 'blur', editPayment, true);
listen(app, 'submit', event => {
  if (event.target.id !== 'shipping-form') return;
  event.preventDefault();
  const form = event.target;
  let firstInvalid = null;
  for (const input of form.querySelectorAll('input, select')) {
    if (input.name !== 'email') input.value = input.value.trim();
    const error = shippingError(input, form);
    setFieldError(input, error);
    if (error) { input.setAttribute('aria-invalid', 'true'); firstInvalid ||= input; }
  }
  if (firstInvalid) { shippingReady = false; storeRoot.querySelector('#form-error').textContent = 'Revisa los campos señalados para continuar.'; firstInvalid.focus(); return; }
  shipping = Object.fromEntries(new FormData(form));
  shippingReady = true;
  navigation.go('pago');
});
listen(app, 'input', editPayment);
listen(app, 'change', editPayment);
listen(app, 'keydown', event => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.type !== 'radio' || input.form?.id !== 'payment-form') return;
  if (event.key === 'Tab') {
    const radios = [...input.form.querySelectorAll(`input[type="radio"][name="${input.name}"]`)];
    const target = radios[radios.indexOf(input) + (event.shiftKey ? -1 : 1)];
    if (target) { event.preventDefault(); target.focus(); }
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (!input.checked) { input.checked = true; input.dispatchEvent(new Event('change', { bubbles: true })); }
  }
});
listen(app, 'submit', async event => {
  if (event.target.id !== 'payment-form') return;
  event.preventDefault();
  if (!cart.length || !shippingReady || order || navigation.current() !== 'pago') return;
  const form = event.target;
  let firstInvalid = null;
  if (currentFulfillment() === 'online-home') {
    for (const input of form.querySelectorAll('#destination-panel input')) {
      input.value = input.value.trim();
      payment.destination[input.name] = input.value;
      const error = destinationError(input);
      setFieldError(input, error);
      if (error) firstInvalid ||= input;
    }
  }
  if (payment.method === 'online') {
    for (const input of form.querySelectorAll('#card-panel input')) {
      const error = cardError(input);
      setFieldError(input, error);
      if (error) firstInvalid ||= input;
    }
  }
  firstInvalid = form.querySelector('[aria-invalid="true"]');
  if (firstInvalid) {
    storeRoot.querySelector('#form-error').textContent = 'Revisa los campos señalados antes de continuar.';
    firstInvalid.focus();
    return;
  }
  if (catalogState !== 'api') {
    storeRoot.querySelector('#form-error').textContent = 'No se puede confirmar el pedido porque no hay conexión con el catálogo.';
    return;
  }
  let verificationCode = pendingOrderReference;
  if (!verificationCode) {
    try {
      verificationCode = createVerificationCode();
      pendingOrderReference = verificationCode;
    } catch (error) {
      console.error(error);
      storeRoot.querySelector('#form-error').textContent = 'No se pudo generar el código del pedido. Intenta nuevamente.';
      return;
    }
  }
  const payButton = storeRoot.querySelector('[data-pay]');
  payButton.disabled = true;
  let inventoryResult;
  try {
    inventoryResult = await api.placeOrder({
      reference: verificationCode,
      items: cart.map(item => ({ id: item.product.id, quantity: item.quantity }))
    });
  } catch (error) {
    if (error.status === 409) {
      catalogState = await api.loadCatalog();
      if (catalogState !== 'error') syncCartStock();
      render({ keepPosition: true });
    }
    if (/stock insuficiente|inventario no configurado/i.test(error.message)) pendingOrderReference = null;
    const currentButton = storeRoot.querySelector('[data-pay]');
    if (currentButton) currentButton.disabled = false;
    const errorMessage = error.message || 'No se pudo confirmar el pedido. Intenta de nuevo.';
    const errorNode = storeRoot.querySelector('#form-error');
    if (errorNode) errorNode.textContent = errorMessage;
    else announce(errorMessage);
    return;
  }
  pendingOrderReference = null;
  const fulfillment = currentFulfillment();
  for (const change of inventoryResult.stock || []) {
    const product = products.find(item => item.id === change.id);
    if (product && Number.isSafeInteger(change.stock) && change.stock >= 0) product.stock = change.stock;
  }
  order = { reference: verificationCode, items: cart.map(item => ({ ...item })), fulfillment, paymentMethod: payment.method, buyer: { firstName: shipping.firstName, firstSurname: shipping.firstSurname, email: shipping.email, phoneCountry: shipping.phoneCountry, mobile: shipping.mobile }, destination: fulfillment === 'online-home' ? { ...payment.destination } : null, deliveryFee: deliveryFee(fulfillment) };
  cart = [];
  shipping = {};
  shippingReady = false;
  payment = emptyPayment();
  saveCart();
  // Sustituir Pago en el historial y vaciar el carrito impide repetir la simulación.
  replaceRoute('confirmacion');
  announce('Pedido registrado.');
});
listen(storeRoot.querySelector('.skip-link'), 'click', event => { event.preventDefault(); app.focus(); app.scrollIntoView(); });
if (signal.aborted) return;
render();
return render;
})();
};
