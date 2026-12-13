// Two origins keep platform storage isolated during development.
import './card-parlor/server.mjs';
import tap from '../taptap-douxian/ops/server.cjs';
import { resolve } from 'node:path';

await tap.serve(resolve('taptap-douxian/src'),8826);
console.log('小红书    http://127.0.0.1:8793/');
console.log('TapTap   http://127.0.0.1:8826/douxian/');
