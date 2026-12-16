import Film from '../models/Film.js';
import Screen from '../models/Screen.js';
import Screening from '../models/Screening.js';
import { makeCrudRouter, HttpError } from './crud.js';
import { screeningEnd } from '../rules/screenings.js';

async function prepareScreening(body, id) {
  const film = await Film.findById(body.film);
  if (!film) throw new HttpError(400, 'Choose a film from the list');

  const screen = await Screen.findById(body.screen);
  if (!screen) throw new HttpError(400, 'Choose a screen from the list');

  const startsAt = new Date(body.startsAt);
  if (Number.isNaN(startsAt.getTime())) throw new HttpError(400, 'Start time is not valid');

  const endsAt = screeningEnd(startsAt, film.durationMinutes);

  // Two screenings clash when each one starts before the other one ends.
  // When editing, skip the screening being edited (id).
  const clash = await Screening.findOne({
    _id: { $ne: id ?? null },
    screen: screen._id,
    startsAt: { $lt: endsAt },
    endsAt: { $gt: startsAt },
  });
  if (clash) throw new HttpError(409, 'This screen already has a screening at that time');

  return { film: film._id, screen: screen._id, startsAt, endsAt, price: body.price };
}

export default makeCrudRouter(Screening, {
  publicRead: true,
  populate: ['film', 'screen'],
  prepare: prepareScreening,
});