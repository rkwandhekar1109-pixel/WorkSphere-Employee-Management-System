/**
 * Seeds provisional 2027 Maharashtra Marathi Panchang & National/Public holidays.
 *
 * IMPORTANT:
 * - Every festival holiday is marked `isProvisional: true` until verified against the
 *   official Maharashtra Government holiday notification for 2027.
 * - Idempotent: never overwrites a date that Admin has already created or edited.
 *
 * Usage:
 *   node utils/seedHolidays.js
 */
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Holiday = require('../models/Holiday');
const { normalizeToUTCDate } = require('./dateUtils');
const { getOrCreateOfficeSchedule } = require('./scheduleUtils');

dotenv.config();

const PROVISIONAL_NOTE =
  'Provisional date based on Marathi Panchang / standard calendar. Confirm with the official Maharashtra Government holiday notification when published.';

const MAHARASHTRA_2027_HOLIDAYS = [
  {
    date: '2027-01-15',
    nameEn: 'Makar Sankranti',
    nameMr: 'मकर संक्रांत',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-01-26',
    nameEn: 'Republic Day',
    nameMr: 'प्रजासत्ताक दिन',
    type: 'Full Day Holiday',
    category: 'National Holiday',
    isProvisional: false,
    description: 'National holiday across India.',
  },
  {
    date: '2027-02-19',
    nameEn: 'Chhatrapati Shivaji Maharaj Jayanti',
    nameMr: 'छत्रपती शिवाजी महाराज जयंती',
    type: 'Full Day Holiday',
    category: 'Official Public Holiday',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-03-06',
    nameEn: 'Mahashivratri',
    nameMr: 'महाशिवरात्री',
    type: 'Full Day Holiday',
    category: 'Official Public Holiday',
    description: `Falls on Saturday (Weekly Off — not double-counted). ${PROVISIONAL_NOTE}`,
  },
  {
    date: '2027-03-21',
    nameEn: 'Holika Dahan',
    nameMr: 'होलिका दहन',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: `Falls on Sunday (Weekly Off). ${PROVISIONAL_NOTE}`,
  },
  {
    date: '2027-03-22',
    nameEn: 'Holi / Dhulivandan',
    nameMr: 'होळी / धूलिवंदन',
    type: 'Full Day Holiday',
    category: 'Official Public Holiday',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-04-07',
    nameEn: 'Gudi Padwa',
    nameMr: 'गुढी पाडवा',
    type: 'Full Day Holiday',
    category: 'Official Public Holiday',
    description: `Maharashtrian New Year (Chaitra Shukla Pratipada). ${PROVISIONAL_NOTE}`,
  },
  {
    date: '2027-04-14',
    nameEn: 'Dr. Babasaheb Ambedkar Jayanti',
    nameMr: 'डॉ. बाबासाहेब आंबेडकर जयंती',
    type: 'Full Day Holiday',
    category: 'Official Public Holiday',
    description: 'Birth anniversary of Dr. B. R. Ambedkar.',
  },
  {
    date: '2027-04-15',
    nameEn: 'Ram Navami',
    nameMr: 'राम नवमी',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-05-01',
    nameEn: 'Maharashtra Day',
    nameMr: 'महाराष्ट्र दिन',
    type: 'Full Day Holiday',
    category: 'Official Public Holiday',
    isProvisional: false,
    description: 'Maharashtra State Formation Day (falls on Saturday — Weekly Off, not double-counted).',
  },
  {
    date: '2027-05-09',
    nameEn: 'Akshaya Tritiya',
    nameMr: 'अक्षय्य तृतीया',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: `Falls on Sunday (Weekly Off). ${PROVISIONAL_NOTE}`,
  },
  {
    date: '2027-06-18',
    nameEn: 'Vat Pournima',
    nameMr: 'वट पौर्णिमा',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-07-14',
    nameEn: 'Ashadhi Ekadashi',
    nameMr: 'आषाढी एकादशी',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-08-06',
    nameEn: 'Nag Panchami',
    nameMr: 'नाग पंचमी',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-08-15',
    nameEn: 'Independence Day',
    nameMr: 'स्वातंत्र्य दिन',
    type: 'Full Day Holiday',
    category: 'National Holiday',
    isProvisional: false,
    description: 'National holiday across India (falls on Sunday — Weekly Off, not double-counted).',
  },
  {
    date: '2027-08-17',
    nameEn: 'Narali Pournima / Raksha Bandhan',
    nameMr: 'नारळी पौर्णिमा / रक्षाबंधन',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-08-25',
    nameEn: 'Krishna Janmashtami / Gokulashtami',
    nameMr: 'गोकुळाष्टमी / श्रीकृष्ण जन्माष्टमी',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-09-04',
    nameEn: 'Ganesh Chaturthi',
    nameMr: 'गणेश चतुर्थी',
    type: 'Full Day Holiday',
    category: 'Official Public Holiday',
    description: `Falls on Saturday (Weekly Off — not double-counted). ${PROVISIONAL_NOTE}`,
  },
  {
    date: '2027-09-14',
    nameEn: 'Anant Chaturdashi',
    nameMr: 'अनंत चतुर्दशी',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-09-30',
    nameEn: 'Navratri Ghatasthapana',
    nameMr: 'नवरात्री घटस्थापना',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-10-02',
    nameEn: 'Mahatma Gandhi Jayanti',
    nameMr: 'महात्मा गांधी जयंती',
    type: 'Full Day Holiday',
    category: 'National Holiday',
    isProvisional: false,
    description: 'National holiday (falls on Saturday — Weekly Off, not double-counted).',
  },
  {
    date: '2027-10-09',
    nameEn: 'Dussehra (Vijayadashami)',
    nameMr: 'दसरा (विजयादशमी)',
    type: 'Full Day Holiday',
    category: 'Official Public Holiday',
    description: `Falls on Saturday (Weekly Off — not double-counted). ${PROVISIONAL_NOTE}`,
  },
  {
    date: '2027-10-26',
    nameEn: 'Vasubaras',
    nameMr: 'वसुबारस',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: `Opening day of Diwali observances. ${PROVISIONAL_NOTE}`,
  },
  {
    date: '2027-10-27',
    nameEn: 'Dhanteras',
    nameMr: 'धनत्रयोदशी',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-10-28',
    nameEn: 'Narak Chaturdashi',
    nameMr: 'नरक चतुर्दशी',
    type: 'Half Day Holiday',
    category: 'Company Holiday',
    description: `Provisional half-day holiday before Lakshmi Puja. ${PROVISIONAL_NOTE}`,
  },
  {
    date: '2027-10-29',
    nameEn: 'Diwali / Lakshmi Puja',
    nameMr: 'दिवाळी / लक्ष्मीपूजन',
    type: 'Full Day Holiday',
    category: 'Official Public Holiday',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-10-30',
    nameEn: 'Bali Pratipada / Diwali Padwa',
    nameMr: 'बलिप्रतिपदा / दिवाळी पाडवा',
    type: 'Full Day Holiday',
    category: 'Official Public Holiday',
    description: `Falls on Saturday (Weekly Off — not double-counted). ${PROVISIONAL_NOTE}`,
  },
  {
    date: '2027-10-31',
    nameEn: 'Bhaubeej',
    nameMr: 'भाऊबीज',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: `Falls on Sunday (Weekly Off). ${PROVISIONAL_NOTE}`,
  },
  {
    date: '2027-12-13',
    nameEn: 'Datta Jayanti',
    nameMr: 'दत्त जयंती',
    type: 'Optional Holiday',
    category: 'Optional Festival',
    description: PROVISIONAL_NOTE,
  },
  {
    date: '2027-12-25',
    nameEn: 'Christmas',
    nameMr: 'नाताळ / ख्रिसमस',
    type: 'Full Day Holiday',
    category: 'Official Public Holiday',
    isProvisional: false,
    description: 'Falls on Saturday (Weekly Off — not double-counted).',
  },
];

const seedHolidays = async () => {
  await connectDB();
  await getOrCreateOfficeSchedule();

  let inserted = 0;
  for (const item of MAHARASHTRA_2027_HOLIDAYS) {
    const normalized = normalizeToUTCDate(item.date);
    const exists = await Holiday.exists({ date: normalized });
    if (!exists) {
      await Holiday.create({
        date: normalized,
        year: 2027,
        nameEn: item.nameEn,
        nameMr: item.nameMr,
        type: item.type,
        category: item.category,
        description: item.description,
        isPublished: true,
        isProvisional: item.isProvisional !== undefined ? item.isProvisional : true,
      });
      inserted += 1;
    }
  }

  console.log(`Maharashtra 2027 holidays seeded: ${inserted} new (${MAHARASHTRA_2027_HOLIDAYS.length} total defined).`);
  await mongoose.connection.close();
};

if (require.main === module) {
  seedHolidays().catch(async (err) => {
    console.error('Holiday seed failed:', err.message);
    await mongoose.connection.close();
    process.exit(1);
  });
}

module.exports = { MAHARASHTRA_2027_HOLIDAYS, seedHolidays };
