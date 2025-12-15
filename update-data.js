const fs = require('fs');

// Load existing data
const existingData = JSON.parse(fs.readFileSync('./data.json', 'utf8'));

// Official recognition data from MFA Kosovo (excluding 2025 future dates)
const recognitions = {
  'Costa Rica': { date: '2008-02-17', nth: 1 },
  'United States': { date: '2008-02-18', nth: 2 },
  'France': { date: '2008-02-18', nth: 3 },
  'Albania': { date: '2008-02-18', nth: 4 },
  'Turkey': { date: '2008-02-18', nth: 5 },
  'United Kingdom': { date: '2008-02-18', nth: 6 },
  'Afghanistan': { date: '2008-02-18', nth: 7 },
  'Australia': { date: '2008-02-19', nth: 8 },
  'Senegal': { date: '2008-02-19', nth: 9 },
  'Germany': { date: '2008-02-20', nth: 10 },
  'Latvia': { date: '2008-02-20', nth: 11 },
  'Denmark': { date: '2008-02-21', nth: 12 },
  'Estonia': { date: '2008-02-21', nth: 13 },
  'Italy': { date: '2008-02-21', nth: 14 },
  'Luxembourg': { date: '2008-02-21', nth: 15 },
  'Peru': { date: '2008-02-22', nth: 16 },
  'Belgium': { date: '2008-02-24', nth: 17 },
  'Poland': { date: '2008-02-26', nth: 18 },
  'Switzerland': { date: '2008-02-27', nth: 19 },
  'Austria': { date: '2008-02-28', nth: 20 },
  'Ireland': { date: '2008-02-29', nth: 21 },
  'Sweden': { date: '2008-03-04', nth: 22 },
  'Netherlands': { date: '2008-03-04', nth: 23 },
  'Iceland': { date: '2008-03-05', nth: 24 },
  'Slovenia': { date: '2008-03-05', nth: 25 },
  'Finland': { date: '2008-03-07', nth: 26 },
  'Japan': { date: '2008-03-18', nth: 27 },
  'Canada': { date: '2008-03-18', nth: 28 },
  'Monaco': { date: '2008-03-19', nth: 29 },
  'Hungary': { date: '2008-03-19', nth: 30 },
  'Croatia': { date: '2008-03-19', nth: 31 },
  'Bulgaria': { date: '2008-03-20', nth: 32 },
  'Liechtenstein': { date: '2008-03-25', nth: 33 },
  'South Korea': { date: '2008-03-28', nth: 34 },
  'Norway': { date: '2008-03-28', nth: 35 },
  'Marshall Islands': { date: '2008-04-17', nth: 36 },
  'Nauru': { date: '2008-04-23', nth: 37 },
  'Burkina Faso': { date: '2008-04-23', nth: 38 },
  'Lithuania': { date: '2008-05-06', nth: 39 },
  'San Marino': { date: '2008-05-12', nth: 40 },
  'Czech Republic': { date: '2008-05-21', nth: 41 },
  'Liberia': { date: '2008-05-30', nth: 42 },
  'Sierra Leone': { date: '2008-06-11', nth: 43 },
  'Colombia': { date: '2008-08-04', nth: 44 },
  'Belize': { date: '2008-08-07', nth: 45 },
  'Malta': { date: '2008-08-22', nth: 46 },
  'Samoa': { date: '2008-09-15', nth: 47 },
  'Portugal': { date: '2008-10-07', nth: 48 },
  'Montenegro': { date: '2008-10-09', nth: 49 },
  'North Macedonia': { date: '2008-10-09', nth: 50 },
  'United Arab Emirates': { date: '2008-10-14', nth: 51 },
  'Malaysia': { date: '2008-10-30', nth: 52 },
  'Federated States of Micronesia': { date: '2008-12-05', nth: 53 },
  'Panama': { date: '2009-01-16', nth: 54 },
  'Maldives': { date: '2009-02-19', nth: 55 },
  'Palau': { date: '2009-03-06', nth: 56 },
  'Gambia': { date: '2009-04-07', nth: 57 },
  'Saudi Arabia': { date: '2009-04-20', nth: 58 },
  'Comoros': { date: '2009-05-14', nth: 59 },
  'Bahrain': { date: '2009-05-19', nth: 60 },
  'Dominican Republic': { date: '2009-07-10', nth: 61 },
  'Jordan': { date: '2009-07-17', nth: 62 },
  'New Zealand': { date: '2009-11-09', nth: 63 },
  'Malawi': { date: '2009-12-14', nth: 64 },
  'Mauritania': { date: '2010-01-12', nth: 65 },
  'Eswatini': { date: '2010-04-12', nth: 66 },
  'Vanuatu': { date: '2010-04-28', nth: 67 },
  'Djibouti': { date: '2010-05-08', nth: 68 },
  'Somalia': { date: '2010-05-19', nth: 69 },
  'Honduras': { date: '2010-09-03', nth: 70 },
  'Kiribati': { date: '2010-10-29', nth: 71 },
  'Tuvalu': { date: '2010-11-18', nth: 72 },
  'Qatar': { date: '2011-01-07', nth: 73 },
  'Guinea-Bissau': { date: '2011-01-10', nth: 74 },
  'Oman': { date: '2011-02-04', nth: 75 },
  'Andorra': { date: '2011-06-08', nth: 76 },
  'Central African Republic': { date: '2011-07-22', nth: 77 },
  'Guinea': { date: '2011-08-12', nth: 78 },
  'Niger': { date: '2011-08-15', nth: 79 },
  'Benin': { date: '2011-08-18', nth: 80 },
  'Saint Lucia': { date: '2011-08-19', nth: 81 },
  'Gabon': { date: '2011-09-15', nth: 82 },
  'Ivory Coast': { date: '2011-09-16', nth: 83 },
  'Kuwait': { date: '2011-10-11', nth: 84 },
  'Ghana': { date: '2012-01-23', nth: 85 },
  'Haiti': { date: '2012-02-10', nth: 86 },
  'Sao Tome and Principe': { date: '2012-03-13', nth: 87 },
  'Brunei': { date: '2012-04-25', nth: 88 },
  'Chad': { date: '2012-06-01', nth: 89 },
  'Timor Leste': { date: '2012-09-20', nth: 90 },
  'Saint Kitts and Nevis': { date: '2012-10-28', nth: 91 },
  'Papua New Guinea': { date: '2012-10-03', nth: 92 },
  'Burundi': { date: '2012-10-16', nth: 93 },
  'Fiji': { date: '2012-11-19', nth: 94 },
  'Dominica': { date: '2012-12-11', nth: 95 },
  'Pakistan': { date: '2012-12-24', nth: 96 },
  'Guyana': { date: '2013-03-16', nth: 97 },
  'Tanzania': { date: '2013-05-29', nth: 98 },
  'Yemen': { date: '2013-06-11', nth: 99 },
  'Egypt': { date: '2013-06-26', nth: 100 },
  'El Salvador': { date: '2013-08-29', nth: 101 },
  'Thailand': { date: '2013-09-24', nth: 102 },
  'Grenada': { date: '2013-09-25', nth: 103 },
  'Libya': { date: '2013-09-25', nth: 104 },
  'Lesotho': { date: '2014-02-11', nth: 105 },
  'Tonga': { date: '2014-05-15', nth: 106 },
  'Togo': { date: '2014-07-02', nth: 107 },
  'Solomon Islands': { date: '2014-08-05', nth: 108 },
  'Cook Islands': { date: '2015-05-18', nth: 109 },
  'Antigua and Barbuda': { date: '2015-05-19', nth: 110 },
  'Niue': { date: '2015-06-23', nth: 111 },
  'Suriname': { date: '2016-07-08', nth: 112 },
  'Singapore': { date: '2016-12-01', nth: 113 },
  'Bangladesh': { date: '2017-02-27', nth: 114 },
  'Madagascar': { date: '2017-11-24', nth: 115 },
  'Barbados': { date: '2018-02-15', nth: 116 },
  'Israel': { date: '2021-02-01', nth: 117 },
};

// Update existing data and add new countries
const newData = { ...existingData };

// Update recognizing countries
Object.entries(recognitions).forEach(([country, info]) => {
  if (!newData[country]) {
    newData[country] = { member_of: [], recognitions: [] };
  }
  newData[country].recognitions = [{
    does_recognise: true,
    date_of_recognition: info.date,
    nth_country_to_recognize: info.nth
  }];
});

// Ensure non-recognizing countries have does_recognise: false
const removed = [];
Object.keys(newData).forEach(country => {
  if (!recognitions[country] && country !== 'Kosovo') {
    if (newData[country].recognitions && newData[country].recognitions[0] && newData[country].recognitions[0].does_recognise === true) {
      // Country was marked as recognizing but is not in official list
      removed.push(country);
      newData[country].recognitions[0].does_recognise = false;
      delete newData[country].recognitions[0].date_of_recognition;
      delete newData[country].recognitions[0].nth_country_to_recognize;
    }
  }
});

if (removed.length > 0) {
  console.log('Countries removed from recognizers (not in official MFA list):');
  removed.forEach(c => console.log('  -', c));
}

// Count new additions
const newRecognizers = Object.keys(recognitions).filter(c =>
  !existingData[c] || !existingData[c].recognitions || !existingData[c].recognitions[0] || !existingData[c].recognitions[0].does_recognise
);
console.log('\nNew countries added/updated:', newRecognizers.length);
if (newRecognizers.length > 0) {
  newRecognizers.forEach(c => console.log('  +', c));
}

// Write updated data
fs.writeFileSync('./data.json', JSON.stringify(newData, null, 2));
console.log('\n✅ data.json updated with', Object.keys(recognitions).length, 'recognizing countries');
