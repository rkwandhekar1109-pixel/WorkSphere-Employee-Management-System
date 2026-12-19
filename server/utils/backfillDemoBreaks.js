/**
 * Idempotent historical demo break backfill for seeded employees (WS-1001..WS-1008)
 * on past dates (< 2026-12-19) ONLY.
 *
 * Strictly preserves:
 * - All checkInTime and checkOutTime values
 * - All genuine live employee sessions (anything with `checkInAt`)
 * - All Absent records and any record that already has breaks
 * - Today (2026-12-19) and any future dates
 */
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');

dotenv.config();

const DEMO_EMP_IDS = ['WS-1001', 'WS-1002', 'WS-1003', 'WS-1004', 'WS-1005', 'WS-1006', 'WS-1007', 'WS-1008'];
const CUTOFF_DATE = new Date('2026-12-19T00:00:00.000Z');

const toMinutes = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
};

const istDateTime = (dateKey, hhmm) => new Date(`${dateKey}T${hhmm}:00+05:30`);

const buildBreakIntervals = (dateKey, inMin, outMin, variantIndex) => {
  const candidates = [];

  if (inMin <= 9 * 60 + 30 && outMin >= 18 * 60) {
    if (variantIndex % 3 === 0) {
      // 2 breaks: 01:00 PM - 01:30 PM (30m) + 04:00 PM - 04:15 PM (15m) = 45m
      candidates.push(['13:00', '13:30'], ['16:00', '16:15']);
    } else if (variantIndex % 3 === 1) {
      // 1 break: 01:15 PM - 02:00 PM (45m)
      candidates.push(['13:15', '14:00']);
    } else {
      // 2 breaks: 01:00 PM - 01:30 PM (30m) + 04:15 PM - 04:30 PM (15m) = 45m
      candidates.push(['13:00', '13:30'], ['16:15', '16:30']);
    }
  } else if (inMin <= 11 * 60 && outMin >= 13 * 60 + 30) {
    // Shorter shift: alternate between 1 short 15m tea break and 0 breaks
    if (variantIndex % 2 === 0) {
      candidates.push(['11:15', '11:30']);
    }
  }

  return candidates
    .filter(([s, e]) => toMinutes(s) > inMin && toMinutes(e) < outMin)
    .map(([s, e]) => {
      const startTime = istDateTime(dateKey, s);
      const endTime = istDateTime(dateKey, e);
      return {
        startTime,
        endTime,
        durationSeconds: Math.round((endTime.getTime() - startTime.getTime()) / 1000),
      };
    });
};

const run = async () => {
  await connectDB();

  const demoEmps = await Employee.find({ employeeId: { $in: DEMO_EMP_IDS } })
    .select('_id employeeId fullName')
    .lean();
  const empById = new Map(demoEmps.map((e) => [e._id.toString(), e]));

  const records = await Attendance.find({
    employee: { $in: demoEmps.map((e) => e._id) },
    date: { $lt: CUTOFF_DATE },
    status: { $ne: 'Absent' },
    checkInAt: null,
  }).sort({ date: 1, employee: 1 });

  let updated = 0;
  let skipped = 0;

  for (let idx = 0; idx < records.length; idx += 1) {
    const rec = records[idx];
    if (Array.isArray(rec.breaks) && rec.breaks.length > 0) {
      skipped += 1;
      continue;
    }

    const inMin = toMinutes(rec.checkInTime);
    const outMin = toMinutes(rec.checkOutTime);
    if (inMin === null || outMin === null || outMin <= inMin) {
      skipped += 1;
      continue;
    }

    const dateKey = new Date(rec.date).toISOString().slice(0, 10);
    const breaks = buildBreakIntervals(dateKey, inMin, outMin, idx);
    const totalDurationSeconds = (outMin - inMin) * 60;
    const totalBreakSeconds = breaks.reduce((s, b) => s + b.durationSeconds, 0);
    const netWorkingSeconds = Math.max(0, totalDurationSeconds - totalBreakSeconds);

    rec.breaks = breaks;
    rec.totalDurationSeconds = totalDurationSeconds;
    rec.totalBreakSeconds = totalBreakSeconds;
    rec.netWorkingSeconds = netWorkingSeconds;
    await rec.save();

    updated += 1;
    const emp = empById.get(rec.employee.toString());
    if (updated <= 5) {
      console.log(
        `Sample ${dateKey} ${emp?.employeeId}: gross=${totalDurationSeconds / 60}m, breaks=${breaks.length} (${totalBreakSeconds / 60}m), net=${netWorkingSeconds / 60}m`
      );
    }
  }

  console.log(`Historical demo break backfill complete: updated=${updated}, skipped=${skipped}`);
  await mongoose.connection.close();
};

run().catch(async (err) => {
  console.error('Backfill failed:', err.message);
  await mongoose.connection.close();
  process.exit(1);
});
