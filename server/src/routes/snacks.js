import Snack from '../models/Snack.js';
import { makeCrudRouter } from './crud.js';

export default makeCrudRouter(Snack, { publicRead: true });