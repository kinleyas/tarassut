import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agKapisi, kodUret, ozelMi, buBilgisayarMi, yerelAdresler } from '../lib/ag.mjs';

const istek = (ip, { cookie, method = 'GET' } = {}) => ({ socket: { remoteAddress: ip }, headers: cookie ? { cookie } : {}, method });
const url = (s = '/') => new URL(s, 'http://192.168.1.6:4173');

test('Erişim kodu 8 karakterdir ve karışabilecek harf içermez', () => {
  for (let i = 0; i < 200; i++) assert.match(kodUret(), /^[A-HJ-NP-Z2-9]{8}$/);
});

test('Adres sınıfları doğru ayrılır', () => {
  for (const ip of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) assert.ok(buBilgisayarMi(ip), ip);
  for (const ip of ['192.168.1.20', '10.0.0.5', '172.16.3.4', '172.31.0.1', '::ffff:192.168.1.20']) assert.ok(ozelMi(ip), ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '100.64.0.1', '192.169.0.1']) assert.ok(!ozelMi(ip), ip);
});

test('Sanal makine bağdaştırıcıları telefon adresi olarak gösterilmez', () => {
  const a = { 'Wi-Fi': [{ family: 'IPv4', address: '192.168.1.6', internal: false }], 'VMware Network Adapter VMnet8': [{ family: 'IPv4', address: '192.168.243.1', internal: false }], 'Loopback Pseudo-Interface 1': [{ family: 'IPv4', address: '127.0.0.1', internal: true }] };
  assert.deepEqual(yerelAdresler(a), ['192.168.1.6']);
});

test('Bu bilgisayar serbest; ağdaki cihaz kodla girer, sonra çerezle devam eder', () => {
  const k = agKapisi({ kod: 'ABCD2345', oturum: 'ab12' });
  assert.deepEqual(k.denetle(istek('127.0.0.1'), url()), { izin: true });
  assert.equal(k.denetle(istek('192.168.1.20'), url()).red, 401);
  assert.equal(k.denetle(istek('8.8.8.8'), url('/?kod=ABCD2345')).red, 403);
  const g = k.denetle(istek('192.168.1.20'), url('/?kod=abcd 2345'));
  assert.equal(g.yonlendir, '/');
  assert.match(g.cerez, /^erisim=ab12; HttpOnly; SameSite=Strict; Path=\/$/);
  assert.deepEqual(k.denetle(istek('192.168.1.20', { cookie: 'x=1; erisim=ab12' }), url('/api/bugun')), { izin: true });
  assert.equal(k.denetle(istek('192.168.1.20', { cookie: 'erisim=ab13' }), url('/api/bugun')).red, 401);
  // Kod yalnızca GET ile kabul edilir.
  assert.equal(k.denetle(istek('192.168.1.20', { method: 'POST' }), url('/?kod=ABCD2345')).red, 401);
});

test('On yanlış denemeden sonra doğru kod da kabul edilmez', () => {
  const k = agKapisi({ kod: 'ABCD2345' });
  for (let i = 0; i < 9; i++) assert.match(k.denetle(istek('192.168.1.20'), url('/?kod=YANLIS')).mesaj, /deneme hakkı kaldı/);
  assert.match(k.denetle(istek('192.168.1.20'), url('/?kod=YANLIS')).mesaj, /Çok fazla/);
  assert.equal(k.denetle(istek('192.168.1.20'), url('/?kod=ABCD2345')).red, 429);
  assert.deepEqual(k.denetle(istek('127.0.0.1'), url()), { izin: true });
});
