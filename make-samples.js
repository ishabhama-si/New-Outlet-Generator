/* Writes the fictional sample files. Run: node samples/make-samples.js */
const fs = require('fs'), path = require('path'), E = require('../js/engine.js');
const H = ['Business Profile ID','Client Store ID','Actual Client Store ID','Business Name','Alternative Name','Circle','Address 1','Address 2','Locality','Landmark','City','State','Postcode','Country','ISO Alpha 2','Latitude','Longitude','Place ID','Plus Code','Main Phone','Is Virtual Number','Store Email','Manager Name','Manager Designation','Manager Phone','Manager Email','Primary Category','Category Order Type','Short Description','Description','Business Hours','Weekly Off','Payment Methods','Parking','External Links','Website','QR Code','Short URL','Live Date','Google Post Enabled','Company Retail Store','Can Redirect','Outlet Tag','Sort Order'];
const wk = '2:10:00:19:30, 3:10:00:19:30, 4:10:00:19:30, 5:10:00:19:30, 6:10:00:19:30, 7:10:00:19:30';
const row = (bp, id, circle, a1, a2, loc, lm, city, st, pin, lat, lng, ph, mgr, em) => [bp,id,id,'Lumora Eyewear','',circle,a1,a2,loc,lm,city,st,pin,'India','IN',lat,lng,'ChIJ'+bp,'7JCM+'+id.slice(-2),ph,'Yes',em,mgr,'Store Manager',ph,em,'Optician','Walk-in','Eyewear and eye tests','Lumora Eyewear offers spectacles, sunglasses and eye tests.',wk,'sunday','Cash, Card, UPI','Yes','','https://example.com/'+id,'qr-'+id,'https://example.com/s/'+id,'2026-03-12','Yes','No','0','Optical','99999'];
const ex = [
 row('800100001','LUM001','West','Shop No 4, Sai Arcade','Karve Road','Kothrud','Near Kothrud Bus Depot','Pune','Maharashtra','411038','18.5074120','73.8077310','+919812300001','Rohan Kulkarni','lum001@example.com'),
 row('800100002','LUM002','West','Shop No 12, Galaxy Plaza','SV Road','Andheri West','Opposite Metro Station','Mumbai','Maharashtra','400058','19.1197210','72.8464330','+919812300002','Neha Shah','lum002@example.com'),
 row('800100003','LUM003','South','No 88, Ground Floor','27th Main Road','HSR Layout','','Bengaluru','Karnataka','560102','12.9116110','77.6473200','+919812300003','Arjun Rao','lum003@example.com'),
 row('800100004','LUM004','West','Shop No 7','CG Road','Navrangpura','Near Municipal Market','Ahmedabad','Gujarat','380009','23.0330140','72.5603210','+919812300004','Kavya Patel','lum004@example.com')];
const RH = ['Sr No','Store Code','Store Name','Address','City','State','Pincode','Latitude','Longitude','Manager Name','Contact No','Email ID','Store Timing','Weekly Off'];
const raw = [
 ['1','LUM001','Lumora Kothrud','SHOP NO. 4, SAI ARCADE, KARVE ROAD, KOTHRUD, NEAR KOTHRUD BUS DEPOT','Pune','MH','411038','18.507412','73.807731','Rohan Kulkarni','9812300001','LUM001@example.com','',''],
 ['2','LUM002','Lumora Andheri','Shop No 12, Galaxy Plaza, S.V. Road, Andheri West','Mumbai','Maharashtra','400058','19.119721','72.846433','Imran Sheikh','098123 00022','lum002@example.com','',''],
 ['3','LUM005','Lumora Vijay Nagar','G-12, Orbit Mall, A.B. Road, Vijay Nagar, Opp. C21 Mall, Indore, Pin - 452010','Indore','MP','452010','22.7533','75.8937','VIKAS JAIN','+91 98123 00005','Lum005@Example.com','11 am to 9:30 pm','None'],
 ['4','LUM006','Lumora Baner','Nr. Royal Backery, Baner Rd, Baner, Pune','Pune','Maharastra','411045','','','Sneha Joshi','9812300006 / 9812300007','lum006@example.com','10:30-07:30','Sunday'],
 ['5','800100004','Lumora CG Road','Shop No 7, C.G. Road, Navrangpura','Ahmedabad','Gujarat','380009','','','Kavya Patel','9812300004','lum004@example.com','',''],
 ['6','LUM007','Lumora Gomti Nagar','Shop No. 3/13-A, Vibhuti Khand, Gomti Nagar, Near Summit Building, Tal. Lucknow, Dist. Lucknow','Lucknow','UP','226010','26.8685','81.0060','Aman Verma','919812300008','lum007@example.com','Mon-Sat 10am-8pm, Sun closed',''],
 ['7','LUM007','Lumora Gomti Nagar','Shop No. 3/13-A, Vibhuti Khand, Gomti Nagar','Lucknow','UP','226010','26.8685','81.0060','Aman Verma','919812300008','lum007@example.com','','']];
const e = E.toCSV(H, ex), r = E.toCSV(RH, raw);
fs.writeFileSync(path.join(__dirname, 'sample-export.csv'), e); fs.writeFileSync(path.join(__dirname, 'sample-raw-sheet.csv'), r);
fs.writeFileSync(path.join(__dirname, 'samples.js'), '/* Fictional data for the "Try it with sample files" button. */\nvar SAMPLES=' + JSON.stringify({ exp: e, raw: r }) + ';\n');
