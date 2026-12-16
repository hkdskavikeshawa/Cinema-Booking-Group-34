import Film from '../models/Film.js';
import { makeCrudRouter } from './crud.js';

export default makeCrudRouter(Film, { publicRead: true });