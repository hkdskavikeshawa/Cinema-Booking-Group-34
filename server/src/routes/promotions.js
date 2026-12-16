import Promotion from '../models/Promotion.js';
import { makeCrudRouter } from './crud.js';

export default makeCrudRouter(Promotion, { publicRead: false });