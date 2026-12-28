// Normalize common Hindi voice transcripts and Romanized Hindi before applying the same rules.
export function normalizeRequest(text:string){
 let s=text.toLowerCase().replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406))
 const dictionary:Record<string,string>={
 'ट्री नट्स':'tree nuts','ट्री नट':'tree nut','शेलफिश':'shellfish','शेलफ़िश':'shellfish','मेरा':'mera','मुझे':'mujhe','ऑर्डर':'order','आर्डर':'order','खाना':'khana','शाकाहारी':'vegetarian','जैन':'jain','एलर्जी':'allergy','मूंगफली':'peanut','मूँगफली':'peanut','दूध':'dairy','डेयरी':'dairy','अंडा':'egg','अंडे':'egg','सोया':'soy','ग्लूटेन':'gluten','से':'se','रुपये':'rupaye','रुपए':'rupaye','के अंदर':'ke andar','से कम':'ke andar','कम':'kam','तीखा':'spicy','मसालेदार':'spicy','कहाँ':'kahan','कहां':'kahan','कैंसिल':'cancel','रद्द':'cancel','करो':'karo','कर दो':'kar do','दो':'do','तीन':'teen','एक':'ek','प्लेट':'plate','डोसा':'dosa','पनीर':'paneer','बिरयानी':'biryani','मत रखना':'mat rakhna','नहीं':'nahi','बिना':'bina','चाहिए':'chahiye','दिखाओ':'dikhao'
 }
 for(const key of Object.keys(dictionary).sort((a,b)=>b.length-a.length))s=s.replaceAll(key,dictionary[key])
 return s.replace(/\b(?:moongphali|mungfali|moongfali)\b/g,'peanut').replace(/\b(?:doodh|dudh)\b/g,'dairy')
 .replace(/\b(?:anda|ande)\b/g,'egg').replace(/\bshakahari\b/g,'vegetarian')
 .replace(/\b(?:teekha|tikha|teekhi|masaledar)\b/g,'spicy')
 .replace(/(\d+)\s*(?:rupaye|rupay|rupees|rs|₹)?\s*(?:ke andar|tak|se kam)/g,'under $1')
 .replace(/kam spicy/g,'less spicy').replace(/\b(?:bina|bagair)\b/g,'without')
 .replace(/(peanuts?|groundnuts?|milk|dairy|soya?|tree[ _-]nuts?|eggs?|prawns?|shrimps?|shellfish|gluten)\s+(?:(?:se |ki )?allergy|mat (?:rakhna|dalna|daalo)|nahi(?: chahiye)?)/g,'no $1')
 .replace(/(?:mera |mere )?order (?:kahan|kaha|kidhar)/,'track order')
 .replace(/(?:mera |mere )?order cancel (?:karo|kar do)/,'cancel my order')
 .replace(/\b(ek|do|teen|char|chaar|paanch|\d+)\s*plates?\s*(?:kar do|karo)/,(_,n:string)=>'make it '+({ek:1,do:2,teen:3,char:4,chaar:4,paanch:5}[n]??n))
 .replace(/order (?:karo|kar do)/,'order something')
 .replace(/^(\d+|ek|do|teen) (dosa|idli|biryani|paneer)/,(_,n:string,d:string)=>'order '+({ek:1,do:2,teen:3}[n]??n)+' '+d)
}
