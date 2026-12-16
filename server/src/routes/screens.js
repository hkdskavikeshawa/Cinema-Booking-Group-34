import Screen from '../models/Screen.js';
import { makeCrudRouter, HttpError } from './crud.js';

const MAX_ROWS = 26; // rows are labelled A to Z
const MAX_SEATS = 50;

function prepareScreen(body, id) {
  const { name, rowCount, seatsPerRow } = body;
  const layoutGiven = rowCount !== undefined && rowCount !== '';

  if (!layoutGiven) {
    // A new screen must have a layout. An edit may leave it out.
    if (!id) throw new HttpError(400, 'Number of rows is required');
    return { name };
  }

  const rows = Number(rowCount);
  const seats = Number(seatsPerRow);
  if (!Number.isInteger(rows) || rows < 1 || rows > MAX_ROWS) {
    throw new HttpError(400, `Rows must be a whole number from 1 to ${MAX_ROWS}`);
  }
  if (!Number.isInteger(seats) || seats < 1 || seats > MAX_SEATS) {
    throw new HttpError(400, `Seats per row must be a whole number from 1 to ${MAX_SEATS}`);
  }

  const layout = Array.from({ length: rows }, (_, i) => ({
    row: String.fromCharCode(65 + i), // 65 is the letter A
    seats,
  }));
  return { name, layout };
}

export default makeCrudRouter(Screen, { publicRead: true, prepare: prepareScreen });