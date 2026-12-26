/* Shared forecast implementation: browser, historical replay and regression checks. */
(function (root) {
  'use strict';
  const clip = (v, a, b) => Math.max(a, Math.min(b, v));
  const number = v => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  const identity=typeof module!=='undefined'&&module.exports?require('./player-identity-core.js'):root.PlayerIdentity;
  const key = value => identity.key(value);
  const priorMinutes = price => price >= 14 ? 27 : price >= 10 ? 23 : price >= 7 ? 19 : 14;
  const team = value => {
    const text = String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const aliases = [['efes','Anadolu Efes'],['armani','Milano'],['milan','Milano'],
      ['besiktas','Besiktas'],['crvena','Crvena Zvezda'],['red star','Crvena Zvezda'],
      ['dubai','Dubai'],['barcelona','Barcelona'],['bayern','Bayern Munich'],
      ['fenerbahce','Fenerbahce'],['hapoel','Hapoel Tel Aviv'],['baskonia','Baskonia'],
      ['asvel','ASVEL'],['maccabi','Maccabi Tel Aviv'],['olympiacos','Olympiacos'],
      ['panathinaikos','Panathinaikos'],['paris','Paris'],['partizan','Partizan'],
      ['real madrid','Real Madrid'],['valencia','Valencia'],['virtus','Virtus Bologna'],
      ['zalgiris','Zalgiris'],['monaco','Monaco']];
    return aliases.find(([needle]) => text.includes(needle))?.[1] || value;
  };


  root.PersonalForecast={key,team};
})(globalThis);
