/**
 * Checks that a database created before pending requests is upgraded: the old slot index (upcoming only)
 * is replaced, a pending request then holds its slot, and canceled bookings free it. Uses its own
 * throwaway database name, so nothing else is touched.
 *
 *   npm run check:index     (needs MongoDB at MONGO_URI; the database name is replaced with nn_index_check)
 */
const config = require('../lib/config');
const mongoose = require('mongoose');

let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}${ok ? '' : ` - ${detail}`}`);
};

async function main() {
  const uri = config.MONGO_URI.replace(/\/[^/?]*(\?|$)/, '/nn_index_check$1');
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const Booking = require('../modules/bookings/booking.model');
  const col = Booking.collection;
  const id = () => new mongoose.Types.ObjectId();
  const provider = id();
  const slot = (status) => ({ serviceProviderId: provider, serviceId: id(), user: id(), date: new Date('2030-01-01'), startTime: '10:00', endTime: '11:00', status });
  const rejected = async (doc) => {
    try { await col.insertOne(doc); return false; } catch (e) { return e.code === 11000; }
  };

  // The old index, exactly as earlier versions created it.
  await col.createIndex({ serviceProviderId: 1, date: 1, startTime: 1 },
    { name: 'serviceProviderId_1_date_1_startTime_1', unique: true, partialFilterExpression: { status: 'upcoming' } });
  await col.insertOne(slot('upcoming'));
  check('before the upgrade, a pending request is not protected', !(await rejected(slot('pending'))) && (await col.deleteMany({ status: 'pending' })).deletedCount === 1);

  await Booking.ensureSlotIndex();
  await Booking.ensureSlotIndex();
  check('the upgrade keeps the existing upcoming booking', (await col.countDocuments({ status: 'upcoming' })) === 1);
  check('a pending request cannot take an upcoming slot', await rejected(slot('pending')));
  await col.deleteMany({});
  await col.insertOne(slot('pending'));
  check('an upcoming booking cannot take a pending slot', await rejected(slot('upcoming')));
  check('a second pending request cannot take it either', await rejected(slot('pending')));
  check('a canceled booking does not hold the slot', !(await rejected(slot('canceled'))));
  await col.deleteMany({ status: 'pending' });
  check('once the pending request is gone, the slot is free again', !(await rejected(slot('upcoming'))));
  check('only one slot index exists', (await col.indexes()).filter((i) => i.name === 'serviceProviderId_1_date_1_startTime_1').length === 1);

  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(1); });
