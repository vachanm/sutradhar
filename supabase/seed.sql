-- Sutradhar demo seed (CLAUDE.md §10). Idempotent: wipes all app data and
-- restores the demo state. Times are relative to "today in India", so the
-- field-story show is always tonight. Run by `POST /dev/reset` and by
-- `uv run python -m app.db seed`.
--
-- All troupes, venues, schools, resorts and people are FICTIONAL.
-- Kalaripayattu story text (en/hi/ml) reviewed by the team, 11 Dec 2026.

truncate table
  public.show_reports, public.referral_earnings, public.availability, public.audit_log, public.notifications, public.pending_actions, public.agent_memory,
  public.agent_messages, public.agent_sessions, public.saved_shows, public.follows, public.tips,
  public.reviews, public.payouts, public.payment_reminders, public.contracts, public.quotes,
  public.request_recipients, public.requests, public.tickets, public.bookings,
  public.guide_bookings, public.guide_slots, public.payments, public.shows, public.venues,
  public.referral_partners, public.guides, public.troupe_members, public.artists,
  public.art_forms, public.otp_challenges, public.profiles
  restart identity cascade;
alter sequence public.ticket_serial_seq restart with 1001;

-- ---------------------------------------------------------------------------
-- art forms
-- ---------------------------------------------------------------------------
insert into public.art_forms (slug, name, icon, region, description, story_sections) values
('kalaripayattu',
 '{"en":"Kalaripayattu","ml":"കളരിപ്പയറ്റ്","hi":"कलारीपयट्टु","kn":"ಕಳರಿಪಯಟ್ಟು","ta":"களரிப்பயிற்று"}',
 'kalaripayattu', 'Kerala',
 '{"en":"A martial art from Kerala: body training, wooden and metal weapons, and bare-hand combat."}',
 '{
  "en": [
   {"id":"what","title":"What is Kalaripayattu","text":"Kalaripayattu is a martial art from Kerala, and one of the oldest still practised in India. Students train in a kalari, a training hall that is traditionally sunk below ground level, under a master called the gurukkal. Training begins young and takes many years."},
   {"id":"meippayattu","title":"Meippayattu: body training","text":"The show opens with meippayattu, body training. Watch for high kicks, leaps, turns and deep, low stances named after animals such as the elephant, the lion and the snake. These sequences build the balance and flexibility that every weapon depends on."},
   {"id":"kolthari","title":"Kolthari: wooden weapons","text":"Next come wooden weapons. Fighters spar with the long staff (kettukari), short sticks and the otta, a curved stick shaped like an elephant tusk. Listen to the rhythm of wood on wood: the timing is everything."},
   {"id":"ankathari","title":"Ankathari: metal weapons","text":"Then metal weapons: sword and shield, spear and dagger. The most famous is the urumi, a long, flexible sword that can be worn coiled around the waist. Its blade whips and flashes, so performers keep a wide circle. Please stay seated."},
   {"id":"verumkai","title":"Verumkai: bare hands","text":"Finally, verumkai, bare-hand combat: locks, throws and ways to disarm an attacker. Masters also study marma, the body''s vital points, which is why kalaris are linked with traditional healing."},
   {"id":"tonight","title":"What to watch for tonight","text":"Many evening shows end with performers leaping through rings of fire. Keep your phone''s flash off; it can distract performers at dangerous moments. Applaud between sequences, and if you enjoyed the show, you can tip the troupe in the app afterwards."}
  ],
  "hi": [
   {"id":"what","title":"कलारीपयट्टु क्या है","text":"कलारीपयट्टु केरल की एक युद्ध कला है, और भारत में आज भी सिखाई जाने वाली सबसे पुरानी युद्ध कलाओं में से एक। शिष्य कलरी में अभ्यास करते हैं, जो परंपरागत रूप से ज़मीन से नीचे बना प्रशिक्षण कक्ष होता है, और उनके गुरु को गुरुक्कल कहते हैं। प्रशिक्षण कम उम्र में शुरू होता है और कई साल चलता है।"},
   {"id":"meippayattu","title":"मेइप्पयट्टु: शरीर का अभ्यास","text":"शो की शुरुआत मेइप्पयट्टु से होती है। ऊँची किक, छलाँगें, घुमाव और हाथी, शेर और साँप जैसे जानवरों के नाम वाली नीची मुद्राएँ देखिए। इन्हीं से वह संतुलन और लचीलापन बनता है जिस पर हर हथियार निर्भर है।"},
   {"id":"kolthari","title":"कोलथारी: लकड़ी के हथियार","text":"इसके बाद लकड़ी के हथियार आते हैं: लंबी लाठी (केट्टुकारी), छोटी छड़ें और ओट्टा, हाथी के दाँत जैसी मुड़ी हुई छड़ी। लकड़ी से लकड़ी टकराने की लय सुनिए, यहाँ समय ही सब कुछ है।"},
   {"id":"ankathari","title":"अंकथारी: धातु के हथियार","text":"फिर धातु के हथियार: तलवार और ढाल, भाला और कटार। सबसे प्रसिद्ध है उरुमी, एक लंबी लचीली तलवार जिसे कमर पर लपेटकर पहना जा सकता है। इसकी धार लहराती और चमकती है, इसलिए कलाकार बड़ा घेरा रखते हैं। कृपया अपनी जगह पर बैठे रहें।"},
   {"id":"verumkai","title":"वेरुमकै: खाली हाथ","text":"अंत में वेरुमकै, यानी बिना हथियार की लड़ाई: पकड़, पटकना और हमलावर से हथियार छीनना। गुरु मर्म, यानी शरीर के नाज़ुक बिंदुओं का भी अध्ययन करते हैं, इसलिए कलरी पारंपरिक चिकित्सा से भी जुड़ी है।"},
   {"id":"tonight","title":"आज रात क्या देखें","text":"कई शाम के शो आग के घेरों से छलाँग लगाने के साथ ख़त्म होते हैं। अपने फ़ोन का फ़्लैश बंद रखें, ख़तरनाक पलों में यह कलाकारों का ध्यान भटका सकता है। हर हिस्से के बाद ताली बजाइए, और शो पसंद आए तो बाद में ऐप से मंडली को टिप दे सकते हैं।"}
  ],
  "ml": [
   {"id":"what","title":"എന്താണ് കളരിപ്പയറ്റ്","text":"കേരളത്തിന്റെ ആയോധനകലയാണ് കളരിപ്പയറ്റ്; ഇന്ത്യയിൽ ഇന്നും അഭ്യസിക്കുന്ന ഏറ്റവും പഴക്കമുള്ള ആയോധനകലകളിൽ ഒന്ന്. പരമ്പരാഗതമായി നിലത്തുനിന്ന് താഴ്ത്തി നിർമ്മിക്കുന്ന കളരിയിൽ, ഗുരുക്കളുടെ കീഴിലാണ് പരിശീലനം. ചെറുപ്രായത്തിൽ തുടങ്ങുന്ന പഠനം വർഷങ്ങളോളം നീളും."},
   {"id":"meippayattu","title":"മെയ്പ്പയറ്റ്: ശരീര പരിശീലനം","text":"മെയ്പ്പയറ്റോടെയാണ് പ്രകടനം തുടങ്ങുന്നത്. ഉയർന്ന കാലുയർത്തലുകൾ, ചാട്ടങ്ങൾ, തിരിവുകൾ, ആന, സിംഹം, പാമ്പ് തുടങ്ങിയ മൃഗങ്ങളുടെ പേരിലുള്ള വടിവുകൾ എന്നിവ ശ്രദ്ധിക്കുക. എല്ലാ ആയുധങ്ങൾക്കും വേണ്ട മെയ്വഴക്കവും സന്തുലനവും ഇതിലൂടെയാണ് ഉണ്ടാകുന്നത്."},
   {"id":"kolthari","title":"കോൽത്താരി: മരായുധങ്ങൾ","text":"തുടർന്ന് മരം കൊണ്ടുള്ള ആയുധങ്ങൾ: നീളൻ വടിയായ കെട്ടുകാരി, ചെറുവടി, ആനക്കൊമ്പിന്റെ ആകൃതിയിലുള്ള ഒറ്റ. മരം മരത്തിൽ മുട്ടുന്ന താളം ശ്രദ്ധിക്കുക; സമയമാണ് എല്ലാം."},
   {"id":"ankathari","title":"അങ്കത്താരി: ലോഹായുധങ്ങൾ","text":"പിന്നെ ലോഹായുധങ്ങൾ: വാളും പരിചയും, കുന്തം, കഠാര. ഏറ്റവും പ്രസിദ്ധം ഉറുമിയാണ്; അരയിൽ ചുറ്റിവയ്ക്കാവുന്ന നീളമുള്ള, വളയുന്ന വാൾ. അതിന്റെ വായ്ത്തല ചുഴറ്റി മിന്നുന്നതിനാൽ കലാകാരന്മാർ വലിയ വൃത്തം പാലിക്കുന്നു. ദയവായി ഇരിപ്പിടത്തിൽ തന്നെ ഇരിക്കുക."},
   {"id":"verumkai","title":"വെറുംകൈ: ആയുധമില്ലാതെ","text":"ഒടുവിൽ വെറുംകൈ പ്രയോഗം: പിടുത്തങ്ങൾ, വീഴ്ത്തലുകൾ, എതിരാളിയുടെ ആയുധം പിടിച്ചുവാങ്ങൽ. ഗുരുക്കന്മാർ ശരീരത്തിലെ മർമ്മങ്ങളും പഠിക്കുന്നു; അതിനാലാണ് കളരി പാരമ്പര്യ ചികിത്സയുമായി ബന്ധപ്പെട്ടിരിക്കുന്നത്."},
   {"id":"tonight","title":"ഇന്ന് രാത്രി ശ്രദ്ധിക്കേണ്ടത്","text":"പല സന്ധ്യാ പ്രകടനങ്ങളും തീവളയങ്ങളിലൂടെയുള്ള ചാട്ടത്തോടെയാണ് അവസാനിക്കുന്നത്. ഫോണിന്റെ ഫ്ലാഷ് ഓഫ് ചെയ്യുക; അപകടകരമായ നിമിഷങ്ങളിൽ അത് കലാകാരന്മാരുടെ ശ്രദ്ധ തെറ്റിക്കാം. ഓരോ ഭാഗത്തിനു ശേഷവും കൈയടിക്കാം; ഇഷ്ടപ്പെട്ടാൽ പിന്നീട് ആപ്പിലൂടെ സംഘത്തിന് ടിപ്പ് നൽകാം."}
  ]
 }'),
('kathakali',
 '{"en":"Kathakali","ml":"കഥകളി","hi":"कथकली","kn":"ಕಥಕ್ಕಳಿ","ta":"கதகளி"}',
 'kathakali', 'Kerala',
 '{"en":"Classical dance-drama from Kerala with elaborate make-up, costumes and stories from the epics."}', '{}'),
('mohiniyattam',
 '{"en":"Mohiniyattam","ml":"മോഹിനിയാട്ടം","hi":"मोहिनीअट्टम","kn":"ಮೋಹಿನಿಯಾಟ್ಟಂ","ta":"மோகினியாட்டம்"}',
 'mohiniyattam', 'Kerala',
 '{"en":"Graceful classical dance from Kerala, known for its gentle, swaying movements."}', '{}'),
('yakshagana',
 '{"en":"Yakshagana","kn":"ಯಕ್ಷಗಾನ","hi":"यक्षगान","ml":"യക്ഷഗാനം"}',
 'yakshagana', 'Coastal Karnataka',
 '{"en":"Night-long theatre from coastal Karnataka: dance, music, dialogue and towering headgear."}', '{}'),
('dollu-kunitha',
 '{"en":"Dollu Kunitha","kn":"ಡೊಳ್ಳು ಕುಣಿತ","hi":"डोल्लु कुनिता","ml":"ഡൊള്ളു കുണിത"}',
 'dollu-kunitha', 'Karnataka',
 '{"en":"Powerful drum dance from Karnataka, performed with large drums slung from the shoulders."}', '{}'),
('channapatna-toys',
 '{"en":"Channapatna toys","kn":"ಚನ್ನಪಟ್ಟಣ ಬೊಂಬೆಗಳು","hi":"चन्नपटना खिलौने","ml":"ചന്നപട്ടണ കളിപ്പാട്ടങ്ങൾ"}',
 'craft', 'Karnataka',
 '{"en":"Lacquered wooden toys turned on a lathe, a craft of Channapatna near Bengaluru."}', '{}');

-- ---------------------------------------------------------------------------
-- people (all fictional; phone numbers are demo-only)
-- ---------------------------------------------------------------------------
insert into public.profiles (id, phone, name, role, language, home_location, is_demo) values
('10000000-0000-0000-0000-000000000001', '+919000000001', 'Rajan Gurukkal', 'artist', 'ml', public.geo_point(10.0165, 77.0086), true),
('10000000-0000-0000-0000-000000000002', '+919000000002', 'Narayanan Asan', 'artist', 'ml', public.geo_point(9.9658, 76.2421), true),
('10000000-0000-0000-0000-000000000003', '+919000000003', 'Devika Nair', 'artist', 'ml', public.geo_point(9.9576, 76.2597), true),
('10000000-0000-0000-0000-000000000004', '+919000000004', 'Ganesh Bhat', 'artist', 'kn', public.geo_point(13.3409, 74.7421), true),
('10000000-0000-0000-0000-000000000005', '+919000000005', 'Mahadeva Gowda', 'artist', 'kn', public.geo_point(12.2958, 76.6394), true),
('10000000-0000-0000-0000-000000000006', '+919000000006', 'Shabana Pasha', 'artist', 'kn', public.geo_point(12.6518, 77.2089), true),
('10000000-0000-0000-0000-000000000101', '+919000000101', 'Demo Tourist', 'customer', 'en', public.geo_point(10.0889, 77.0595), true),
('10000000-0000-0000-0000-000000000201', '+919000000201', 'Anita Joseph', 'customer', 'en', public.geo_point(10.0950, 77.0650), true),
('10000000-0000-0000-0000-000000000202', '+919000000202', 'Rohan Mathew', 'customer', 'en', public.geo_point(10.0330, 77.0500), true),
('10000000-0000-0000-0000-000000000301', '+919000000301', 'Meera Thomas', 'guide', 'en', public.geo_point(10.0889, 77.0595), true),
('10000000-0000-0000-0000-000000000302', '+919000000302', 'Arun Kumar', 'guide', 'ta', public.geo_point(10.0200, 77.0150), true),
('10000000-0000-0000-0000-000000000303', '+919000000303', 'Fathima Rahim', 'guide', 'ml', public.geo_point(9.9650, 76.2430), true),
('10000000-0000-0000-0000-000000000304', '+919000000304', 'Prakash Shetty', 'guide', 'kn', public.geo_point(13.3400, 74.7450), true),
('10000000-0000-0000-0000-000000000305', '+919000000305', 'Kavya Rao', 'guide', 'kn', public.geo_point(12.3050, 76.6550), true),
('10000000-0000-0000-0000-000000000401', '+919000000401', 'Anjali (Kala Mitra)', 'helper', 'kn', public.geo_point(12.6500, 77.2050), true),
('10000000-0000-0000-0000-000000000901', '+919000000901', 'Priya S', 'customer', 'en', null, true),
('10000000-0000-0000-0000-000000000902', '+919000000902', 'Daniel M', 'customer', 'en', null, true),
('10000000-0000-0000-0000-000000000903', '+919000000903', 'Kiran R', 'customer', 'hi', null, true);

-- Categories for the demo art forms above.
update public.art_forms set category = c.cat from (values
  ('kalaripayattu','martial'),('kathakali','theatre'),('mohiniyattam','dance'),
  ('yakshagana','theatre'),('dollu-kunitha','drums'),('channapatna-toys','craft')
) as c(slug, cat) where art_forms.slug = c.slug;

-- Art-form catalogue (143 forms). Names are proper nouns; regions are where each form is best known.
insert into public.art_forms (slug, name, icon, region, category) values
('bharatanatyam', '{"en": "Bharatanatyam"}', 'mohiniyattam', 'Tamil Nadu', 'dance'),
('kuchipudi', '{"en": "Kuchipudi"}', 'mohiniyattam', 'Andhra Pradesh', 'dance'),
('odissi', '{"en": "Odissi"}', 'mohiniyattam', 'Odisha', 'dance'),
('kathak', '{"en": "Kathak"}', 'mohiniyattam', 'Uttar Pradesh', 'dance'),
('manipuri', '{"en": "Manipuri"}', 'mohiniyattam', 'Manipur', 'dance'),
('sattriya', '{"en": "Sattriya"}', 'mohiniyattam', 'Assam', 'dance'),
('bihu', '{"en": "Bihu"}', 'mohiniyattam', 'Assam', 'dance'),
('garba', '{"en": "Garba"}', 'mohiniyattam', 'Gujarat', 'dance'),
('dandiya-raas', '{"en": "Dandiya Raas"}', 'mohiniyattam', 'Gujarat', 'dance'),
('tippani', '{"en": "Tippani"}', 'mohiniyattam', 'Gujarat', 'dance'),
('siddi-dhamal', '{"en": "Siddi Dhamal"}', 'mohiniyattam', 'Gujarat', 'dance'),
('bhangra', '{"en": "Bhangra"}', 'mohiniyattam', 'Punjab', 'dance'),
('giddha', '{"en": "Giddha"}', 'mohiniyattam', 'Punjab', 'dance'),
('ghoomar', '{"en": "Ghoomar"}', 'mohiniyattam', 'Rajasthan', 'dance'),
('kalbelia', '{"en": "Kalbelia"}', 'mohiniyattam', 'Rajasthan', 'dance'),
('chari', '{"en": "Chari"}', 'mohiniyattam', 'Rajasthan', 'dance'),
('lavani', '{"en": "Lavani"}', 'mohiniyattam', 'Maharashtra', 'dance'),
('koli', '{"en": "Koli"}', 'mohiniyattam', 'Maharashtra', 'dance'),
('fugdi', '{"en": "Fugdi"}', 'mohiniyattam', 'Goa, Maharashtra', 'dance'),
('dekhni', '{"en": "Dekhni"}', 'mohiniyattam', 'Goa', 'dance'),
('kamsale', '{"en": "Kamsale"}', 'mohiniyattam', 'Karnataka', 'dance'),
('veeragase', '{"en": "Veeragase"}', 'mohiniyattam', 'Karnataka', 'dance'),
('pooja-kunitha', '{"en": "Pooja Kunitha"}', 'mohiniyattam', 'Karnataka', 'dance'),
('huli-vesha', '{"en": "Huli Vesha (tiger dance)"}', 'mohiniyattam', 'Karnataka', 'dance'),
('thiruvathirakali', '{"en": "Thiruvathirakali"}', 'mohiniyattam', 'Kerala', 'dance'),
('oppana', '{"en": "Oppana"}', 'mohiniyattam', 'Kerala', 'dance'),
('margamkali', '{"en": "Margamkali"}', 'mohiniyattam', 'Kerala', 'dance'),
('kolkali', '{"en": "Kolkali"}', 'mohiniyattam', 'Kerala', 'dance'),
('karakattam', '{"en": "Karakattam"}', 'mohiniyattam', 'Tamil Nadu', 'dance'),
('kavadi-attam', '{"en": "Kavadi Attam"}', 'mohiniyattam', 'Tamil Nadu', 'dance'),
('oyilattam', '{"en": "Oyilattam"}', 'mohiniyattam', 'Tamil Nadu', 'dance'),
('mayilattam', '{"en": "Mayilattam"}', 'mohiniyattam', 'Tamil Nadu', 'dance'),
('poikkal-kudhirai', '{"en": "Poikkal Kudhirai"}', 'mohiniyattam', 'Tamil Nadu', 'dance'),
('kummi', '{"en": "Kummi"}', 'mohiniyattam', 'Tamil Nadu, Kerala', 'dance'),
('kolattam', '{"en": "Kolattam"}', 'mohiniyattam', 'Andhra Pradesh, Tamil Nadu', 'dance'),
('veeranatyam', '{"en": "Veeranatyam"}', 'mohiniyattam', 'Andhra Pradesh', 'dance'),
('perini-sivatandavam', '{"en": "Perini Sivatandavam"}', 'mohiniyattam', 'Telangana', 'dance'),
('lambadi', '{"en": "Lambadi"}', 'mohiniyattam', 'Telangana, Andhra Pradesh', 'dance'),
('bathukamma', '{"en": "Bathukamma"}', 'mohiniyattam', 'Telangana', 'dance'),
('dhimsa', '{"en": "Dhimsa"}', 'mohiniyattam', 'Odisha, Andhra Pradesh', 'dance'),
('gotipua', '{"en": "Gotipua"}', 'mohiniyattam', 'Odisha', 'dance'),
('sambalpuri', '{"en": "Sambalpuri"}', 'mohiniyattam', 'Odisha', 'dance'),
('chhau', '{"en": "Chhau"}', 'mohiniyattam', 'Jharkhand, Odisha, West Bengal', 'dance'),
('jhumair', '{"en": "Jhumair"}', 'mohiniyattam', 'Jharkhand', 'dance'),
('karma', '{"en": "Karma"}', 'mohiniyattam', 'Jharkhand, Chhattisgarh', 'dance'),
('panthi', '{"en": "Panthi"}', 'mohiniyattam', 'Chhattisgarh', 'dance'),
('raut-nacha', '{"en": "Raut Nacha"}', 'mohiniyattam', 'Chhattisgarh', 'dance'),
('gaur-maria', '{"en": "Gaur Maria (bison horn dance)"}', 'mohiniyattam', 'Chhattisgarh', 'dance'),
('matki', '{"en": "Matki"}', 'mohiniyattam', 'Madhya Pradesh', 'dance'),
('rai', '{"en": "Rai"}', 'mohiniyattam', 'Madhya Pradesh', 'dance'),
('jat-jatin', '{"en": "Jat-Jatin"}', 'mohiniyattam', 'Bihar', 'dance'),
('jhijhiya', '{"en": "Jhijhiya"}', 'mohiniyattam', 'Bihar', 'dance'),
('raslila', '{"en": "Raslila"}', 'mohiniyattam', 'Uttar Pradesh', 'dance'),
('nati', '{"en": "Nati"}', 'mohiniyattam', 'Himachal Pradesh', 'dance'),
('rouf', '{"en": "Rouf"}', 'mohiniyattam', 'Jammu and Kashmir', 'dance'),
('dumhal', '{"en": "Dumhal"}', 'mohiniyattam', 'Jammu and Kashmir', 'dance'),
('chholiya', '{"en": "Chholiya (sword dance)"}', 'mohiniyattam', 'Uttarakhand', 'dance'),
('cheraw', '{"en": "Cheraw (bamboo dance)"}', 'mohiniyattam', 'Mizoram', 'dance'),
('hojagiri', '{"en": "Hojagiri"}', 'mohiniyattam', 'Tripura', 'dance'),
('nongkrem', '{"en": "Nongkrem"}', 'mohiniyattam', 'Meghalaya', 'dance'),
('wangala', '{"en": "Wangala"}', 'mohiniyattam', 'Meghalaya', 'dance'),
('gambhira', '{"en": "Gambhira"}', 'mohiniyattam', 'West Bengal', 'dance'),
('koodiyattam', '{"en": "Koodiyattam"}', 'yakshagana', 'Kerala', 'theatre'),
('chakyar-koothu', '{"en": "Chakyar Koothu"}', 'yakshagana', 'Kerala', 'theatre'),
('ottamthullal', '{"en": "Ottamthullal"}', 'yakshagana', 'Kerala', 'theatre'),
('therukoothu', '{"en": "Therukoothu"}', 'yakshagana', 'Tamil Nadu', 'theatre'),
('tamasha', '{"en": "Tamasha"}', 'yakshagana', 'Maharashtra', 'theatre'),
('dashavatar', '{"en": "Dashavatar"}', 'yakshagana', 'Goa, Konkan', 'theatre'),
('bhavai', '{"en": "Bhavai"}', 'yakshagana', 'Gujarat', 'theatre'),
('nautanki', '{"en": "Nautanki"}', 'yakshagana', 'Uttar Pradesh', 'theatre'),
('ramlila', '{"en": "Ramlila"}', 'yakshagana', 'Uttar Pradesh', 'theatre'),
('jatra', '{"en": "Jatra"}', 'yakshagana', 'West Bengal', 'theatre'),
('bidesia', '{"en": "Bidesia"}', 'yakshagana', 'Bihar', 'theatre'),
('ankiya-naat', '{"en": "Ankiya Naat"}', 'yakshagana', 'Assam', 'theatre'),
('bhaona', '{"en": "Bhaona"}', 'yakshagana', 'Assam', 'theatre'),
('theyyam', '{"en": "Theyyam"}', 'kathakali', 'Kerala', 'ritual'),
('padayani', '{"en": "Padayani"}', 'kathakali', 'Kerala', 'ritual'),
('bhootha-kola', '{"en": "Bhootha Kola"}', 'kathakali', 'Karnataka', 'ritual'),
('silambam', '{"en": "Silambam"}', 'kalaripayattu', 'Tamil Nadu', 'martial'),
('gatka', '{"en": "Gatka"}', 'kalaripayattu', 'Punjab', 'martial'),
('thang-ta', '{"en": "Thang-Ta"}', 'kalaripayattu', 'Manipur', 'martial'),
('mardani-khel', '{"en": "Mardani Khel"}', 'kalaripayattu', 'Maharashtra', 'martial'),
('pari-khanda', '{"en": "Pari-khanda"}', 'kalaripayattu', 'Bihar', 'martial'),
('raibenshe', '{"en": "Raibenshe"}', 'kalaripayattu', 'West Bengal', 'martial'),
('mallakhamb', '{"en": "Mallakhamb"}', 'kalaripayattu', 'Maharashtra, Madhya Pradesh', 'martial'),
('kushti', '{"en": "Kushti (traditional wrestling)"}', 'kalaripayattu', 'India', 'martial'),
('chenda-melam', '{"en": "Chenda Melam"}', 'dollu-kunitha', 'Kerala', 'drums'),
('panchavadyam', '{"en": "Panchavadyam"}', 'dollu-kunitha', 'Kerala', 'drums'),
('thayambaka', '{"en": "Thayambaka"}', 'dollu-kunitha', 'Kerala', 'drums'),
('dappu', '{"en": "Dappu"}', 'dollu-kunitha', 'Telangana, Andhra Pradesh', 'drums'),
('nadaswaram', '{"en": "Nadaswaram and thavil"}', 'music', 'Tamil Nadu', 'music'),
('carnatic-music', '{"en": "Carnatic music"}', 'music', 'South India', 'music'),
('hindustani-music', '{"en": "Hindustani music"}', 'music', 'North India', 'music'),
('dhrupad', '{"en": "Dhrupad"}', 'music', 'North India', 'music'),
('qawwali', '{"en": "Qawwali"}', 'music', 'North India', 'music'),
('baul', '{"en": "Baul"}', 'music', 'West Bengal', 'music'),
('rabindra-sangeet', '{"en": "Rabindra Sangeet"}', 'music', 'West Bengal', 'music'),
('manganiyar', '{"en": "Manganiyar music"}', 'music', 'Rajasthan', 'music'),
('powada', '{"en": "Powada"}', 'music', 'Maharashtra', 'music'),
('sankirtana', '{"en": "Sankirtana"}', 'music', 'Manipur', 'music'),
('kabigan', '{"en": "Kabigan"}', 'music', 'West Bengal', 'music'),
('pala', '{"en": "Pala"}', 'theatre', 'Odisha', 'story'),
('burra-katha', '{"en": "Burra Katha"}', 'theatre', 'Andhra Pradesh, Telangana', 'story'),
('villu-pattu', '{"en": "Villu Pattu"}', 'theatre', 'Tamil Nadu', 'story'),
('harikatha', '{"en": "Harikatha"}', 'theatre', 'South India', 'story'),
('pandavani', '{"en": "Pandavani"}', 'theatre', 'Chhattisgarh', 'story'),
('pabuji-ki-phad', '{"en": "Pabuji ki Phad"}', 'theatre', 'Rajasthan', 'story'),
('dastangoi', '{"en": "Dastangoi"}', 'theatre', 'Delhi', 'story'),
('kathputli', '{"en": "Kathputli (string puppets)"}', 'puppet', 'Rajasthan', 'puppetry'),
('bommalattam', '{"en": "Bommalattam"}', 'puppet', 'Tamil Nadu', 'puppetry'),
('tholpavakoothu', '{"en": "Tholpavakoothu (shadow puppets)"}', 'puppet', 'Kerala', 'puppetry'),
('togalu-gombeyata', '{"en": "Togalu Gombeyata (shadow puppets)"}', 'puppet', 'Karnataka', 'puppetry'),
('tholu-bommalata', '{"en": "Tholu Bommalata (shadow puppets)"}', 'puppet', 'Andhra Pradesh', 'puppetry'),
('putul-nach', '{"en": "Putul Nach"}', 'puppet', 'West Bengal', 'puppetry'),
('madhubani', '{"en": "Madhubani painting"}', 'brush', 'Bihar', 'painting'),
('warli', '{"en": "Warli painting"}', 'brush', 'Maharashtra', 'painting'),
('pattachitra', '{"en": "Pattachitra"}', 'brush', 'Odisha, West Bengal', 'painting'),
('kalamkari', '{"en": "Kalamkari"}', 'brush', 'Andhra Pradesh', 'painting'),
('gond-art', '{"en": "Gond art"}', 'brush', 'Madhya Pradesh', 'painting'),
('pithora', '{"en": "Pithora painting"}', 'brush', 'Gujarat', 'painting'),
('phad-painting', '{"en": "Phad painting"}', 'brush', 'Rajasthan', 'painting'),
('tanjore-painting', '{"en": "Tanjore painting"}', 'brush', 'Tamil Nadu', 'painting'),
('mysore-painting', '{"en": "Mysore painting"}', 'brush', 'Karnataka', 'painting'),
('kerala-mural', '{"en": "Kerala mural painting"}', 'brush', 'Kerala', 'painting'),
('kolam-rangoli', '{"en": "Kolam and rangoli"}', 'brush', 'India', 'painting'),
('dhokra', '{"en": "Dhokra metal casting"}', 'craft', 'Chhattisgarh, Odisha, West Bengal', 'craft'),
('blue-pottery', '{"en": "Blue pottery"}', 'craft', 'Rajasthan', 'craft'),
('bidriware', '{"en": "Bidriware"}', 'craft', 'Karnataka', 'craft'),
('kondapalli-toys', '{"en": "Kondapalli toys"}', 'craft', 'Andhra Pradesh', 'craft'),
('etikoppaka-toys', '{"en": "Etikoppaka toys"}', 'craft', 'Andhra Pradesh', 'craft'),
('bandhani', '{"en": "Bandhani tie-dye"}', 'craft', 'Gujarat, Rajasthan', 'craft'),
('block-printing', '{"en": "Hand block printing"}', 'craft', 'Rajasthan', 'craft'),
('chikankari', '{"en": "Chikankari embroidery"}', 'craft', 'Uttar Pradesh', 'craft'),
('kantha', '{"en": "Kantha embroidery"}', 'craft', 'West Bengal', 'craft'),
('sikki-grass', '{"en": "Sikki grass craft"}', 'craft', 'Bihar', 'craft'),
('aranmula-kannadi', '{"en": "Aranmula mirror"}', 'craft', 'Kerala', 'craft'),
('coir-craft', '{"en": "Coir craft"}', 'craft', 'Kerala', 'craft'),
('handloom-weaving', '{"en": "Handloom weaving"}', 'craft', 'India', 'craft'),
('pottery', '{"en": "Pottery"}', 'craft', 'India', 'craft'),
('terracotta', '{"en": "Terracotta"}', 'craft', 'India', 'craft'),
('stone-carving', '{"en": "Stone carving"}', 'craft', 'India', 'craft'),
('bamboo-craft', '{"en": "Bamboo and cane craft"}', 'craft', 'Northeast India', 'craft'),
('heritage-walk', '{"en": "Heritage walk"}', 'walk', 'India', 'walk')
on conflict (slug) do nothing;


insert into public.artists (id, profile_id, troupe_name, art_forms, bio, troupe_size, home_location,
  travel_radius_km, usual_fee, languages, avatar_media, verified, verification_notes, managed_by_helper_id) values
('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Mazhavil Kalari Sangham',
 '{kalaripayattu}', 'A family kalari in Anachal, Munnar, performing for visitors every evening.', 5,
 public.geo_point(10.0165, 77.0086), 120, 25000, '{ml,en}', 'asset:kalari-weapons', true, 'Verified by Kala Mitra visit', null),
('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'Kayal Kathakali Yogam',
 '{kathakali}', 'Kathakali artists performing short evening plays in Fort Kochi.', 8,
 public.geo_point(9.9658, 76.2421), 200, 40000, '{ml,en}', null, true, null, null),
('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 'Nila Nritya Kalari',
 '{mohiniyattam}', 'Mohiniyattam dancers and musicians from Mattancherry.', 4,
 public.geo_point(9.9576, 76.2597), 150, 20000, '{ml,en,hi}', null, true, null, null),
('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000004', 'Kadal Yakshagana Mandali',
 '{yakshagana}', 'A touring Yakshagana troupe from Udupi.', 14,
 public.geo_point(13.3409, 74.7421), 300, 45000, '{kn,en}', null, true, null, null),
('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000005', 'Hasiru Dollu Balaga',
 '{dollu-kunitha}', 'Dollu Kunitha drummers from the villages around Mysuru.', 12,
 public.geo_point(12.2958, 76.6394), 250, 30000, '{kn}', null, false, 'Video pending', null),
('20000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000006', 'Marada Bombe Kalavidaru',
 '{channapatna-toys}', 'Wooden toy makers from Channapatna who show the lathe and lacquer craft.', 3,
 public.geo_point(12.6518, 77.2089), 80, 8000, '{kn,hi}', null, false, null, '10000000-0000-0000-0000-000000000401');

insert into public.troupe_members (artist_id, name, role, share_percent) values
('20000000-0000-0000-0000-000000000001', 'Rajan Gurukkal', 'Gurukkal, lead', 30),
('20000000-0000-0000-0000-000000000001', 'Anil Kumar', 'Fire rings, urumi', 17.5),
('20000000-0000-0000-0000-000000000001', 'Sreejith P', 'Sword and shield', 17.5),
('20000000-0000-0000-0000-000000000001', 'Vishnu R', 'Sticks, body training', 17.5),
('20000000-0000-0000-0000-000000000001', 'Akhil Das', 'Body training', 17.5);

insert into public.guides (id, profile_id, languages, areas, bio, home_location, rate_hour, rate_day, meeting_points, verified) values
('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000301', '{en,ml,hi}', '{Munnar town,Tea estates,Anachal}',
 'Born in Munnar. Tea-estate walks and evening show visits with the story explained.', public.geo_point(10.0889, 77.0595), 500, 3000,
 '[{"name":"Munnar bus stand","lat":10.0889,"lng":77.0595}]', true),
('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000302', '{ta,ml,en}', '{Anachal,Chithirapuram}',
 'Spice-garden walks and Kalaripayattu show visits in Tamil and Malayalam.', public.geo_point(10.0200, 77.0150), 400, 2500,
 '[{"name":"Anachal junction","lat":10.0170,"lng":77.0090}]', true),
('50000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000303', '{en,ml,hi}', '{Fort Kochi,Mattancherry}',
 'Heritage walks in Fort Kochi, ending at an evening Kathakali show.', public.geo_point(9.9650, 76.2430), 600, 3500,
 '[{"name":"Fort Kochi beach entrance","lat":9.9663,"lng":76.2397}]', true),
('50000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000304', '{kn,en,hi}', '{Udupi,Malpe}',
 'Temple-town walks and Yakshagana evenings explained in Kannada, Hindi and English.', public.geo_point(13.3400, 74.7450), 450, 2800,
 '[{"name":"Udupi bus stand","lat":13.3410,"lng":74.7470}]', true),
('50000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000305', '{kn,en,ta}', '{Mysuru,Channapatna}',
 'Palace-city walks and day trips to the Channapatna toy workshops.', public.geo_point(12.3050, 76.6550), 500, 3000,
 '[{"name":"Mysuru palace north gate","lat":12.3052,"lng":76.6552}]', false);

-- Guide slots: next 3 days, three slots a day, all open.
insert into public.guide_slots (guide_id, starts_at, ends_at)
select g.id, public.ist_at(d, s.t), public.ist_at(d, s.t) + s.len
from public.guides g
cross join generate_series(0, 2) as d
cross join (values (time '09:00', interval '2 hours'), (time '14:00', interval '2 hours'),
                   (time '16:30', interval '90 minutes')) as s(t, len)
where public.ist_at(d, s.t) > now();

insert into public.referral_partners (name, type, code, fee_percent, phone, area) values
('Suresh K (taxi)', 'driver', 'SURESH-TAXI', 5, '+919000000501', 'Munnar'),
('Mist Valley Homestay', 'homestay', 'MISTVALLEY', 7, '+919000000502', 'Chithirapuram'),
('Cardamom Hills Hotel', 'hotel', 'CARDAMOM', 6, '+919000000503', 'Munnar');

-- ---------------------------------------------------------------------------
-- venues (fictional)
-- ---------------------------------------------------------------------------
insert into public.venues (id, name, address, area, location, capacity, type, added_by) values
('30000000-0000-0000-0000-000000000001', 'Mazhavil Kalari Hall', 'Anachal, Munnar, Idukki', 'Munnar', public.geo_point(10.0165, 77.0086), 50, 'theatre', '10000000-0000-0000-0000-000000000001'),
('30000000-0000-0000-0000-000000000002', 'Kayal Kalakendram', 'Near the beach road, Fort Kochi', 'Kochi', public.geo_point(9.9658, 76.2421), 60, 'theatre', '10000000-0000-0000-0000-000000000002'),
('30000000-0000-0000-0000-000000000003', 'Nila Arts Hall', 'Jew Town Road, Mattancherry', 'Kochi', public.geo_point(9.9576, 76.2597), 40, 'hall', '10000000-0000-0000-0000-000000000003'),
('30000000-0000-0000-0000-000000000004', 'Kadal Ranga Mandira', 'Car Street area, Udupi', 'Udupi', public.geo_point(13.3409, 74.7421), 120, 'theatre', '10000000-0000-0000-0000-000000000004'),
('30000000-0000-0000-0000-000000000005', 'Hasiru Bayalu Grounds', 'Outer Ring Road, Mysuru', 'Mysuru', public.geo_point(12.2958, 76.6394), 80, 'outdoor', '10000000-0000-0000-0000-000000000005'),
('30000000-0000-0000-0000-000000000006', 'Marada Bombe Workshop', 'Toy Street, Channapatna', 'Channapatna', public.geo_point(12.6518, 77.2089), 20, 'workshop', '10000000-0000-0000-0000-000000000006'),
('30000000-0000-0000-0000-000000000007', 'Hillview Public School grounds', 'Munnar', 'Munnar', public.geo_point(10.0950, 77.0650), 400, 'school', null),
('30000000-0000-0000-0000-000000000008', 'Mist Valley Homestay lawn', 'Chithirapuram, Munnar', 'Munnar', public.geo_point(10.0330, 77.0500), 25, 'homestay', null);

-- ---------------------------------------------------------------------------
-- shows
-- ---------------------------------------------------------------------------
insert into public.shows (id, artist_id, venue_id, art_form, title, description, starts_at, duration_min,
  seats_total, price, status, media, story_languages, deal_price, deal_active, published_at, accessibility_notes) values
-- 1. The field-story show: tonight 6–7 pm, 50 seats, ₹400, 30 sold (60%).
('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
 'kalaripayattu', 'Kalaripayattu: Fire and Steel',
 'An hour of Kerala''s martial art in a small kalari: body training, sticks, sword and shield, the urumi, and the fire rings to close.',
 public.ist_at(0, '18:00'), 60, 50, 400, 'published', '{asset:kalari-fire-rings,asset:kalari-sparks}', '{en,hi,ml}',
 null, false, now() - interval '20 days', 'Three steps down into the hall. Front row is close to the fire.'),
('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
 'kalaripayattu', 'Kalaripayattu: Fire and Steel',
 'An hour of Kerala''s martial art in a small kalari: body training, sticks, sword and shield, the urumi, and the fire rings to close.',
 public.ist_at(1, '18:00'), 60, 50, 400, 'published', '{asset:kalari-sparks}', '{en,hi,ml}', null, false, now() - interval '20 days', null),
('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
 'kalaripayattu', 'Urumi: The Flexible Sword',
 'A weekend special built around the urumi and sword-and-shield fights.',
 public.ist_next_dow(0, '18:00'), 60, 50, 450, 'published', '{asset:kalari-urumi}', '{en,hi,ml}', null, false, now() - interval '10 days', null),
-- 4. A late show with a last-minute deal the artist already approved.
('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
 'kalaripayattu', 'Kalaripayattu: Late Show',
 'A shorter late-evening show for visitors who missed the six o''clock.',
 public.ist_at(0, '19:30'), 45, 50, 400, 'published', '{asset:kalari-weapons}', '{en,ml}', 300, true, now() - interval '5 days', null),
('40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002',
 'kathakali', 'Kathakali: Keechaka Vadham',
 'A shortened evening performance of Keechaka Vadham. Arrive early to watch the make-up being applied.',
 public.ist_at(0, '17:00'), 90, 60, 500, 'published', '{}', '{en}', null, false, now() - interval '15 days', null),
('40000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002',
 'kathakali', 'Kathakali: Kalyanasougandhikam',
 'Bhima''s journey to find the fragrant flower, told through Kathakali.',
 public.ist_next_dow(6, '17:00'), 90, 60, 500, 'published', '{}', '{en}', null, false, now() - interval '15 days', null),
('40000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000003',
 'mohiniyattam', 'Mohiniyattam: Evening Recital',
 'Solo and group pieces with live music, introduced in English.',
 public.ist_at(0, '19:00'), 75, 40, 450, 'published', '{}', '{}', null, false, now() - interval '12 days', 'Ground floor, step-free.'),
('40000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000003',
 'mohiniyattam', 'Mohiniyattam: Sunday Recital',
 'Solo and group pieces with live music.',
 public.ist_next_dow(0, '18:30'), 75, 40, 450, 'published', '{}', '{}', null, false, now() - interval '12 days', 'Ground floor, step-free.'),
('40000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000004',
 'yakshagana', 'Yakshagana: Tales from the Mahabharata',
 'A three-hour evening performance with drums, song, dialogue and the famous towering headgear.',
 public.ist_next_dow(6, '20:00'), 180, 120, 300, 'published', '{}', '{}', null, false, now() - interval '9 days', null),
('40000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000004',
 'yakshagana', 'Yakshagana: An Evening of Battle Stories',
 'Shorter Yakshagana for first-time visitors.',
 public.ist_at(1, '20:00'), 120, 120, 250, 'published', '{}', '{}', null, false, now() - interval '9 days', null),
('40000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000005',
 'dollu-kunitha', 'Dollu Kunitha: Thunder Drums',
 'Twelve drummers, big drums and acrobatic formations in the open air.',
 public.ist_next_dow(0, '17:30'), 45, 80, 250, 'published', '{}', '{}', null, false, now() - interval '7 days', 'Open ground; bring water.'),
('40000000-0000-0000-0000-000000000012', '20000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000006',
 'channapatna-toys', 'Channapatna Toys: Lathe and Lacquer',
 'Watch wooden toys turned on the lathe and coloured with natural lacquer, then try it yourself.',
 public.ist_next_dow(6, '11:00'), 90, 20, 350, 'published', '{}', '{}', null, false, now() - interval '6 days', 'Family friendly. Seated workshop.'),
-- 13. A draft for the demo artist (next week).
('40000000-0000-0000-0000-000000000013', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
 'kalaripayattu', 'Kalaripayattu: Weekend Special', null,
 public.ist_at(8, '18:00'), 60, 50, 400, 'draft', '{}', '{}', null, false, null, null),
-- 14. Last week's show, completed (reviews + earnings history).
('40000000-0000-0000-0000-000000000014', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
 'kalaripayattu', 'Kalaripayattu: Fire and Steel',
 'An hour of Kerala''s martial art in a small kalari.',
 public.ist_at(-3, '18:00'), 60, 50, 400, 'completed', '{asset:kalari-fire-rings}', '{en,hi,ml}', null, false, now() - interval '30 days', null);

-- Sold seats: confirmed bookings of 2 (and 1 for odd counts) by seed buyers, each with a ticket.
create or replace function pg_temp.seed_sell(p_show uuid, p_sold int, p_checked_in boolean default false)
returns void language plpgsql as $$
declare
  v_price int;
  v_left int := p_sold;
  v_qty int;
  v_i int := 0;
  v_buyers uuid[] := array['10000000-0000-0000-0000-000000000901', '10000000-0000-0000-0000-000000000902',
                           '10000000-0000-0000-0000-000000000903']::uuid[];
  v_booking uuid;
begin
  select coalesce(case when deal_active then deal_price end, price) into v_price from public.shows where id = p_show;
  while v_left > 0 loop
    v_qty := least(2, v_left);
    insert into public.bookings (show_id, customer_id, qty, price_each, amount, status, confirmed_at, created_at)
    values (p_show, v_buyers[1 + v_i % 3], v_qty, v_price, v_qty * v_price, 'confirmed',
            now() - make_interval(hours => 2 + v_i), now() - make_interval(hours => 2 + v_i))
    returning id into v_booking;
    insert into public.tickets (booking_id, admits, checked_in_at)
    values (v_booking, v_qty, case when p_checked_in then now() - interval '3 days' end);
    v_left := v_left - v_qty;
    v_i := v_i + 1;
  end loop;
end $$;

select pg_temp.seed_sell('40000000-0000-0000-0000-000000000001', 30);
select pg_temp.seed_sell('40000000-0000-0000-0000-000000000002', 12);
select pg_temp.seed_sell('40000000-0000-0000-0000-000000000003', 22);
select pg_temp.seed_sell('40000000-0000-0000-0000-000000000004', 8);
select pg_temp.seed_sell('40000000-0000-0000-0000-000000000005', 41);
select pg_temp.seed_sell('40000000-0000-0000-0000-000000000006', 18);
select pg_temp.seed_sell('40000000-0000-0000-0000-000000000007', 15);
select pg_temp.seed_sell('40000000-0000-0000-0000-000000000008', 9);
select pg_temp.seed_sell('40000000-0000-0000-0000-000000000009', 64);
select pg_temp.seed_sell('40000000-0000-0000-0000-000000000010', 70);
select pg_temp.seed_sell('40000000-0000-0000-0000-000000000011', 20);
select pg_temp.seed_sell('40000000-0000-0000-0000-000000000012', 6);
select pg_temp.seed_sell('40000000-0000-0000-0000-000000000014', 44, true);

-- ---------------------------------------------------------------------------
-- reviews
-- ---------------------------------------------------------------------------
insert into public.reviews (show_id, artist_id, customer_id, rating, text, language) values
('40000000-0000-0000-0000-000000000014', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000901', 5,
 'Incredible energy in such a small hall. The urumi fight had everyone holding their breath.', 'en'),
('40000000-0000-0000-0000-000000000014', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000902', 5,
 'We only found this through our driver. Wish we had known about it earlier in the trip!', 'en'),
('40000000-0000-0000-0000-000000000014', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000903', 4,
 'बहुत अच्छा शो। आग वाले घेरे सबसे शानदार थे।', 'hi'),
(null, '20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000901', 5,
 'Watching the make-up being applied before the show was a highlight.', 'en'),
(null, '20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000902', 5,
 'Beautiful, calm and very well introduced.', 'en'),
(null, '20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000903', 4,
 'Long but worth it. The drummers were amazing.', 'en');

-- ---------------------------------------------------------------------------
-- private bookings
-- ---------------------------------------------------------------------------
-- (a) A school's Republic Day request waiting in Rajan's inbox.
insert into public.requests (id, organiser_id, organisation, event_type, art_form, event_date, start_time,
  audience_size, budget, location_text, location, details, status) values
('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000201', 'Hillview Public School',
 'Republic Day celebration', 'kalaripayattu',
 (select case when d <= make_date(extract(year from d)::int, 1, 26)
              then make_date(extract(year from d)::int, 1, 26)
              else make_date(extract(year from d)::int + 1, 1, 26) end
  from (select (now() at time zone 'Asia/Kolkata')::date as d) x),
 '09:30', 400, 25000, 'Hillview Public School grounds, Munnar', public.geo_point(10.0950, 77.0650),
 '{"duration_min":45,"notes":"Morning programme on the school grounds. Students aged 10 to 16. A short talk about the art form after the show would be lovely.","contact_name":"Anita Joseph"}',
 'open');
insert into public.request_recipients (request_id, artist_id, status) values
('60000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'new');

-- (b) Eight days after a resort event, the balance is still unpaid (day 3 and 7 reminders sent).
insert into public.requests (id, organiser_id, organisation, event_type, art_form, event_date, start_time,
  audience_size, budget, location_text, location, details, status, created_at) values
('60000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000202', 'Tea Valley Resorts',
 'Guest evening performance', 'kalaripayattu', ((now() at time zone 'Asia/Kolkata')::date - 8), '19:00',
 80, 30000, 'Mist Valley Homestay lawn, Chithirapuram', public.geo_point(10.0330, 77.0500),
 '{"duration_min":60,"contact_name":"Rohan Mathew"}', 'contracted', now() - interval '30 days');
insert into public.request_recipients (request_id, artist_id, status) values
('60000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'quoted');
insert into public.quotes (id, request_id, artist_id, amount, advance_percent, message, status, created_at) values
('61000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
 30000, 30, 'Five performers, one hour, including the fire rings.', 'accepted', now() - interval '28 days');
insert into public.contracts (id, quote_id, request_id, artist_id, organiser_id, terms, event_date, fee,
  advance_percent, balance_due_date, artist_confirmed_at, organiser_confirmed_at, otp_verified, status, created_at) values
('62000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000002',
 '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000202',
 '{"performers":5,"duration_min":60,"venue":"Mist Valley Homestay lawn, Chithirapuram","cancellation":"Full advance refunded if cancelled 7+ days before; 50% within 7 days.","balance_terms":"Balance due on the day of the event."}',
 ((now() at time zone 'Asia/Kolkata')::date - 8), 30000, 30, ((now() at time zone 'Asia/Kolkata')::date - 8),
 now() - interval '27 days', now() - interval '26 days', true, 'signed', now() - interval '27 days');
insert into public.payments (id, type, amount, status, provider, test_mode, payer_id, payee_artist_id, contract_id, due_date, paid_at, created_at) values
('63000000-0000-0000-0000-000000000001', 'advance', 9000, 'paid', 'mock', true, '10000000-0000-0000-0000-000000000202',
 '20000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000002',
 ((now() at time zone 'Asia/Kolkata')::date - 25), now() - interval '25 days', now() - interval '26 days'),
('63000000-0000-0000-0000-000000000002', 'balance', 21000, 'pending', 'mock', true, '10000000-0000-0000-0000-000000000202',
 '20000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000002',
 ((now() at time zone 'Asia/Kolkata')::date - 8), null, now() - interval '26 days');
insert into public.payment_reminders (payment_id, contract_id, day_after_event, channel, message, sent_at) values
('63000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000002', 3, 'in_app',
 'Gentle reminder: the balance of ₹21,000 for the Kalaripayattu evening is now due.', now() - interval '5 days'),
('63000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000002', 7, 'push',
 'Second reminder: ₹21,000 is still due for the Kalaripayattu evening, as agreed in the contract.', now() - interval '1 day');

-- ---------------------------------------------------------------------------
-- agent memory for the demo artist
-- ---------------------------------------------------------------------------
insert into public.agent_memory (artist_id, key, value) values
('20000000-0000-0000-0000-000000000001', 'usual_venue', '{"venue_id":"30000000-0000-0000-0000-000000000001","name":"Mazhavil Kalari Hall"}'),
('20000000-0000-0000-0000-000000000001', 'usual_show', '{"start":"18:00","duration_min":60,"seats":50,"price":400}'),
('20000000-0000-0000-0000-000000000001', 'reply_language', '"ml"');
