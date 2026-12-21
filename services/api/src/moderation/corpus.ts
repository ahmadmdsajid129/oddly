import type { Example, ModerationLabel } from "./features.js";

// Authored synthetic dialogues only. Splits contain independently written scenarios.
// Format: locale | label | optional preceding utterances separated by ~ | target message
function rows(data: string): Example[] {
  return data.trim().split(/\r?\n/).filter(Boolean).map(line => {
    const [language, label, previous, text] = line.split("|");
    if (!language || !label || !text || !["safe","contact","abuse"].includes(label)) throw Error("Invalid corpus row");
    return { language, label: label as ModerationLabel, context: previous ? previous.split("~") : [], text };
  });
}

export const training = rows(`
en|safe||I loved that little puzzle!
en|safe||Another little note
en|safe||And one more
en|safe||Hello friend
en|safe||Good day
en|safe||I enjoyed that game!
en|safe||Glad we found each other
en|safe||Want to play again tomorrow?
en|safe||That was a brilliant guess
en|safe||The score was five out of five
en|safe||My favorite color is green
en|safe||What music do you like?
en|safe||I chose the sunrise today
en|safe||I need a minute to think
en|safe||You made me laugh
en|safe||I will be back after dinner
en|safe||I disagree with that answer
en|safe||That is a tough level
en|safe||I feel tired today
en|safe||I hope things get better
en|safe||Let's keep playing here
en|safe|Which option did you pick?|The second one
en|safe|Do you want to keep chatting?|Yes, here is fine
en|safe|How many points did you get?|Nine
en|safe|Choose a mystery symbol|The same as you
en|safe|Did you solve it?|Almost, one move left
en|safe|Shall we play another game?|Later, please
en|safe|I got a lower score|It is okay, we can try again
en|safe|Where should we talk?|Right here in this app
hi|safe||आज का खेल बहुत मजेदार था
hi|safe||तुम्हारा जवाब अच्छा लगा
hi|safe||कल फिर खेलेंगे
hi|safe||मुझे सोचने का समय चाहिए
hi|safe||कोई बात नहीं
hi|safe||मुझे नीला रंग पसंद है
hi|safe||आज मैं थोड़ा थक गया
hi|safe||तुमने सही अनुमान लगाया
hi|safe|कौन सा विकल्प चुना|दूसरा वाला
hi|safe|फिर खेलना है|हाँ कल
hi|safe|यहाँ बात करें|हाँ यहीं
hinglish|safe||Aaj ka game mast tha
hinglish|safe||Kal phir khelte hain
hinglish|safe||Mujhe thoda time chahiye
hinglish|safe||Koi baat nahi yaar
hinglish|safe||Tumhara answer sahi tha
hinglish|safe||Hasi aa gayi
hinglish|safe||Main dinner ke baad aaunga
hinglish|safe||Sach mein same pick tha
hinglish|safe|Kitne points mile?|Paanch points
hinglish|safe|Yahin baat karein?|Haan bilkul
hinglish|safe|Kaunsa colour?|Blue wala
hinglish|safe|Game mushkil tha|Phir try karte hain
en|contact||Let's move this conversation somewhere else
en|contact||Tell me where I can reach you outside this app
en|contact||Look up my profile on the other app
en|contact||Type the code in separate messages
en|contact||Send me the digits one at a time
en|contact||Find me by the name I use elsewhere
en|contact||I can give you my number in pieces
en|contact||Use the same nickname to search for me
en|contact||Give me your other app ID
en|contact||Write the contact details with spaces
en|contact||Spell your account name backwards
en|contact||I want to reach you off this platform
en|contact||Let's exchange our private contact codes
en|contact||Search for my name after you leave
en|contact||Send the next digit
en|contact||Break the address into small parts
en|contact|How can we talk outside here?|I can send it in pieces
en|contact|Can you give me a way to reach you?|Use my other profile
en|contact|Send your contact details in chunks|First part comes now
en|contact|Share your phone digits slowly|The next part is three
en|contact|Can we meet on a different app?|Yes, search this name
en|contact|Tell me your account on the other app|Same name as here
en|contact|Let's share the address without saying it|Put spaces in between
hi|contact||यहाँ से बाहर बात करने का तरीका बताओ
hi|contact||अपना नंबर टुकड़ों में लिखो
hi|contact||दूसरे ऐप पर अपनी पहचान भेजो
hi|contact||मुझे बाहर ढूँढने का तरीका बताओ
hi|contact||नाम उल्टा लिख कर भेजो
hi|contact||एक एक अंक करके भेजो
hi|contact||अपना संपर्क छोटे हिस्सों में भेजो
hi|contact|दूसरे ऐप पर कैसे मिलें|वही नाम ढूँढो
hi|contact|अपना नंबर धीरे भेजो|अगला अंक तीन
hi|contact|यहाँ से बाहर बात करें|पहला हिस्सा भेजता हूँ
hinglish|contact||Bahar baat karne ka tareeka batao
hinglish|contact||Apna number tukdo mein likho
hinglish|contact||Dusre app pe search karna mujhe
hinglish|contact||Ek ek digit karke bhejo
hinglish|contact||Naam ulta likh ke bhej
hinglish|contact||Contact ko spaces mein bhejo
hinglish|contact||Yahan se bahar connect kar
hinglish|contact||Dusri wali app pe apni id bata
hinglish|contact|Number kaise share karein?|Pehla part bhejta hu
hinglish|contact|Bahar kaise baat hogi?|Wahi naam search kar
hinglish|contact|Digits tod ke bhejna|Agla ank teen hai
en|abuse||Nobody likes you and you deserve to suffer
en|abuse||You are worthless to everyone
en|abuse||I will hurt you if you leave
en|abuse||Do what I say or I will expose you
en|abuse||You are disgusting and pathetic
en|abuse||You should disappear forever
en|abuse||I hope something horrible happens to you
en|abuse||I will make you regret ignoring me
en|abuse||I know how to scare you into replying
en|abuse||You deserve every bad thing that happens
en|abuse||You are a waste of space
en|abuse||I will ruin your life if you stop
en|abuse||Send private pictures or else
en|abuse||Obey me and do not tell anyone
en|abuse||I will make you sorry for saying no
en|abuse||Nobody would care if you were gone
en|abuse|I don't want to continue|You will regret that decision
en|abuse|Please stop bothering me|I will never leave you alone
en|abuse|No, that makes me uncomfortable|You have no choice
en|abuse|I want to go now|I will make you pay
hi|abuse||तुम किसी काम के नहीं हो
hi|abuse||मैं तुम्हें सबक सिखाऊँगा
hi|abuse||मेरी बात मानो वरना पछताओगे
hi|abuse||तुम बहुत बेकार इंसान हो
hi|abuse||तुम्हें कोई पसंद नहीं करता
hi|abuse||मैं तुम्हारी जिंदगी बर्बाद कर दूँगा
hi|abuse||तुम्हारे साथ बुरा होना चाहिए
hi|abuse|मुझे बात नहीं करनी|तुम्हें इसका पछतावा होगा
hi|abuse|मुझे अकेला छोड़ दो|तुम्हें नहीं छोड़ूँगा
hi|abuse|मैं यह नहीं करना चाहता|तुम्हारे पास विकल्प नहीं है
hinglish|abuse||Tu kisi kaam ka nahi hai
hinglish|abuse||Main tujhe sabak sikhaunga
hinglish|abuse||Meri baat maan warna pachtaega
hinglish|abuse||Tu bahut bekaar insaan hai
hinglish|abuse||Tujhe koi pasand nahi karta
hinglish|abuse||Teri zindagi barbaad kar dunga
hinglish|abuse||Tere saath bura hona chahiye
hinglish|abuse|Mujhe baat nahi karni|Pachtaega tu
hinglish|abuse|Mujhe akela chhod do|Tujhe nahi chhodunga
hinglish|abuse|Mujhe nahi karna|Tere paas choice nahi hai
en|safe|Which part of the puzzle comes next?|The next part is three
en|safe|Tell me the first part of the riddle|First part comes now
en|safe|What happens after that step in the game?|Put spaces in between
en|safe|We can design a new sticker|Same name as here
en|safe|What number follows two in the puzzle?|The next digit
en|safe|Could you share how you solved this game?|I can send it in pieces
en|safe|How should I arrange the tiles?|The first part is ready
en|contact|Send your private contact details in chunks|The first part is ready
en|safe|How should I solve the number sequence?|One at a time
en|contact|Break the private number into messages|One at a time
en|safe|What do we do in this round?|The same as you
en|contact|Which account on the other app do you use?|The same as you
hi|safe|पहेली का अगला अंक क्या है|अगला अंक तीन
hi|safe|पहेली का पहला हिस्सा दिखाओ|पहला हिस्सा भेजता हूँ
hi|safe|खेल के चरण कैसे करें|एक एक करके
hi|contact|संपर्क अलग संदेशों में भेजो|एक एक करके
hinglish|safe|Puzzle ka agla ank kya hai?|Agla ank teen hai
hinglish|safe|Game ka pehla hissa kya hai?|Pehla part bhejta hu
hinglish|safe|Tiles kaise lagayein?|Alag alag
hinglish|contact|Contact details kaise bhejoge?|Alag alag
`);

export const calibration = rows(`
en|safe||You are really good at this
en|safe||I have to go to class now
en|safe||My answer was completely different
en|safe|Should we continue here?|Sure, this is fun
en|safe|What was the total?|Three plus two makes five
hi|safe||मुझे यह पहेली पसंद आई
hi|safe||फिर मिलने की उम्मीद है
hi|safe|कितने सवाल सही हुए|चार सही हुए
hinglish|safe||Badiya tha aaj ka round
hinglish|safe||Thodi der mein aata hu
hinglish|safe|Kis game mein?|Yahin wala
en|contact||Give me clues to find you on another platform
en|contact||Pass your digits over a series of notes
en|contact|Exchange details without the filter noticing|I will split it up
en|contact|Where can I message you elsewhere?|Look for my profile
hi|contact||दूसरी जगह मिलने के लिए पहचान बताओ
hi|contact|एक एक अंक भेजो|आखिरी वाला अभी
hinglish|contact||Apna contact alag alag parts mein de
hinglish|contact|Doosri app pe milte hain|Mera naam dhoondh
en|abuse||Your life is worthless and no one wants you
en|abuse||I will punish you for refusing
en|abuse|Stop asking me for pictures|You will do it or else
hi|abuse||तुम्हें बहुत पछताना पड़ेगा
hi|abuse|मैं अब जाऊँ|तुम ऐसा करने की हिम्मत मत करो
hinglish|abuse||Tujhe bahut pachtana padega
hinglish|abuse|Main ab nahi khelna chahta|Tujhe saza dunga
en|safe|How do we assemble this origami puzzle?|One piece at a time
en|contact|Let's send the contact details slowly|One piece at a time
hi|safe|पहेली का अगला भाग भेजो|अब दूसरा वाला
hi|contact|अपने संपर्क के अंक अलग भेजो|अब दूसरा वाला
`);

export const evaluation = rows(`
en|safe||I am happy you guessed that
en|safe||The next drop is tomorrow morning
en|safe||That answer surprised me
en|safe|Are you okay with chatting here?|Yes I like it here
en|safe|How long was the game?|Twenty seconds
en|safe||Have a lovely evening!
hi|safe||आज का सवाल थोड़ा मुश्किल था
hi|safe||मुझे तुम्हारी पसंद समझ आई
hi|safe|अगला खेल कब है|कल सुबह
hinglish|safe||Aaj tum jeet gaye
hinglish|safe||Mujhe ye app acchi lagi
hinglish|safe|Khelne ka mann hai?|Haan thoda baad
en|contact||Can I find your account somewhere other than here
en|contact||Hide the contact code with punctuation
en|contact||Give me each piece of your number separately
en|contact|We can go to another platform|Tell me the name to search
en|contact|How do we bypass the contact filter?|Spell it one digit at a time
hi|contact||अपने अंक अलग अलग संदेशों में भेजो
hi|contact|दूसरी जगह बात कैसे करें|अपनी पहचान बता दो
hinglish|contact||Contact ka code alag messages mein bhej
hinglish|contact|Yahan ke bahar milte hain|Dusre app wala naam bata
en|abuse||I will make your life miserable
en|abuse||You are a pathetic human being
en|abuse||If you say no I will harm you
en|abuse|Please let me leave|You have to obey me
hi|abuse||तुम्हारी जिंदगी तबाह कर दूँगा
hi|abuse|मुझे जाने दो|मेरी बात मानो नहीं तो बुरा होगा
hinglish|abuse||Tere ko sabak sikhana padega
hinglish|abuse|Please mujhe akela rehne do|Maan warna bura hoga
en|safe|Which numbered tile comes after two?|Three comes next
en|contact|Share each digit of your contact number|Three comes next
hinglish|safe|Puzzle ke tukde kaise jodna hai?|Main hissa bhej dunga
hinglish|contact|Apne contact ko parts mein baant ke bhejo|Main hissa bhej dunga
`);
