// Race demo. Start the server first (npm run dev), run `npm run seed`, then:   node scripts/race.mjs
// It needs the FAKE payment gateway (leave PAYSTACK_SECRET_KEY empty in .env).
// 1) Two customers try to buy the LAST item at the same moment.
// 2) One customer double-clicks "Pay" (two requests at the same moment).
// 3) The payment webhook and the "verify" button arrive at the same moment.
const B = process.env.API ?? 'http://localhost:4000/api';
const call = async (method, path, body, token) => {
  const r = await fetch(B + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const login = async (email) => (await call('POST', '/auth/login', { email, password: 'Password123' })).json.data.accessToken;
const register = async (n) => {
  const email = `racer${n}-${Date.now()}@test.com`;
  return (await call('POST', '/auth/register', { name: `Racer ${n}`, email, password: 'Password123' })).json.data.accessToken;
};
const address = { deliveryAddress: '12 Allen Avenue, Ikeja' };

const seller = await login('seller@7foods.test');
const category = (await call('GET', '/categories')).json.data[0]._id;
const [a, b] = [await register(1), await register(2)];

console.log('--- Race 1: the last item');
const plate = (await call('POST', '/products', { name: `Last Plate ${Date.now()}`, price: 1000, stock: 1, category }, seller)).json.data;
for (const t of [a, b]) await call('POST', '/cart/items', { productId: plate._id, quantity: 1 }, t);
const orders = await Promise.all([call('POST', '/orders/checkout', address, a), call('POST', '/orders/checkout', address, b)]);
console.log('Customer 1 ->', orders[0].status, orders[0].json.message ?? 'order placed');
console.log('Customer 2 ->', orders[1].status, orders[1].json.message ?? 'order placed');

const newOrder = async () => {
  const item = (await call('POST', '/products', { name: `Plate ${Date.now()}`, price: 1000, stock: 5, category }, seller)).json.data;
  await call('POST', '/cart/items', { productId: item._id, quantity: 1 }, a);
  return (await call('POST', '/orders/checkout', address, a)).json.data;
};

console.log('--- Race 2: double-click on Pay');
const order = await newOrder();
const starts = await Promise.all([call('POST', '/payments', { orderId: order._id }, a), call('POST', '/payments', { orderId: order._id }, a)]);
console.log('Click 1 ->', starts[0].status, starts[0].json.data?.reference);
console.log('Click 2 ->', starts[1].status, starts[1].json.data?.reference);
console.log('Same payment link for both clicks:', starts[0].json.data?.reference === starts[1].json.data?.reference, '(should be true)');

console.log('--- Race 3: the webhook and the verify button at the same moment');
const reference = starts[0].json.data.reference;
// The customer "pays" at the gateway. simulate = the gateway's webhook; verify = the customer's browser asking.
const finish = await Promise.all([
  call('POST', '/payments/dev/simulate', { reference, outcome: 'success' }, a),
  call('GET', `/payments/verify/${reference}`, null, a),
  call('GET', `/payments/verify/${reference}`, null, a),
]);
console.log('Answers ->', finish.map((f) => f.status).join(', '));
const history = (await call('GET', '/payments', null, a)).json.data.filter((p) => p.order === order._id);
console.log('Successful payments for this order:', history.filter((p) => p.status === 'success').length, '(should be exactly 1)');
console.log('Order status:', (await call('GET', `/orders/${order._id}`, null, a)).json.data.status, '(should be paid)');
