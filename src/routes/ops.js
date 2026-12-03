const express = require('express');
const wrap = require('../lib/wrap');
const chaos = require('../chaos');

const router = express.Router();

router.use('/chaos', (req, res, next) => (chaos.enabled() ? next() : res.status(404).render('error', { title: 'Not found', status: 404, message: 'We could not find that page.' })));

router.get('/chaos', wrap(async (_req, res) => {
  res.render('chaos', { title: 'Chaos mode', state: await chaos.get() });
}));

router.post('/chaos', wrap(async (req, res) => {
  const preset = req.body.preset;
  let state;
  if (preset === 'off') state = await chaos.set(0, 0);
  else if (preset === 'errors') state = await chaos.set(40, 0);
  else if (preset === 'slow') state = await chaos.set(0, 1500);
  else if (preset === 'meltdown') state = await chaos.set(80, 2000);
  else state = await chaos.set(req.body.errorRate, req.body.latencyMs);
  req.session.flash = { type: 'ok', text: `Chaos updated: ${state.errorRate}% errors, ${state.latencyMs} ms added latency.` };
  res.redirect('/chaos');
}));

module.exports = router;
