// Boylam ve enlemi harita birimine çevirir (Mercator). Altlık ve noktalar aynı fonksiyonu kullanır.
export const SINIR = { bati: 4, dogu: 68, guney: 9, kuzey: 58 };
export const OLCEK = 20; // Boylam derecesi başına birim
const merc = (e) => (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (e * Math.PI) / 360));
const UST = merc(SINIR.kuzey);
export const izdusum = (boylam, enlem) => [(boylam - SINIR.bati) * OLCEK, (UST - merc(enlem)) * OLCEK];
export const EN = (SINIR.dogu - SINIR.bati) * OLCEK;
export const BOY = Math.round(izdusum(0, SINIR.guney)[1]);
// Yarıçapı kilometreden harita birimine çevirir; Mercator'da ölçek enleme bağlıdır.
export const kmBirim = (km, enlem) => (km / 111.32 / Math.cos((enlem * Math.PI) / 180)) * OLCEK;
