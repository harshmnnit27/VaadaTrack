import React, { createContext, useContext, useEffect, useState } from 'react';

export const languages = {
  en:['English','English'], hi:['Hindi','हिन्दी'], bn:['Bengali','বাংলা'], ta:['Tamil','தமிழ்'],
};
const phrases = {
  'Read manifestos':['घोषणापत्र पढ़ें','ইশতেহার পড়ুন','தேர்தல் அறிக்கைகளைப் படிக்கவும்'],
  'Compare parties':['दलों की तुलना करें','দলের তুলনা করুন','கட்சிகளை ஒப்பிடுக'],
  'Ask AI about a promise':['वादे के बारे में AI से पूछें','প্রতিশ্রুতি নিয়ে AI-কে জিজ্ঞাসা করুন','வாக்குறுதி பற்றி AI-யிடம் கேளுங்கள்'],
  Home:['मुखपृष्ठ','হোম','முகப்பு'],
  Promises:['वादे','প্রতিশ্রুতি','வாக்குறுதிகள்'],
  Parties:['दल','দল','கட்சிகள்'],
  Manifestos:['घोषणापत्र','ইশতেহার','தேர்தல் அறிக்கைகள்'],
  Insights:['विश्लेषण','বিশ্লেষণ','பகுப்பாய்வு'],
  Compare:['तुलना','তুলনা','ஒப்பிடுக'],
  'Ask AI':['AI से पूछें','AI-কে জিজ্ঞাসা করুন','AI உதவி'],
  'Log in':['लॉग इन','লগ ইন','உள்நுழைக'],
  'Sign up':['पंजीकरण','নিবন্ধন','பதிவு'],
  'Sign out':['लॉग आउट','লগ আউট','வெளியேறு'],
  'My dashboard':['मेरा खाता','আমার অ্যাকাউন্ট','எனது கணக்கு'],
  'Language & reading':['भाषा और पढ़ना','ভাষা ও পড়া','மொழி மற்றும் வாசிப்பு'],
  'Text size':['अक्षर का आकार','অক্ষরের আকার','எழுத்து அளவு'],
  'Save data':['कम डेटा इस्तेमाल करें','ডেটা সাশ্রয়','தரவைச் சேமி'],
  'Install app':['ऐप इंस्टॉल करें','অ্যাপ ইনস্টল করুন','செயலியை நிறுவு'],
  'Promises made.':['वादे किए।','কথা দিলেন।','வாக்குறுதிகள்'],
  'Promises kept?':['निभाए भी?','কথা রাখলেন?','நிறைவேறினவா?'],
  'India’s election promise tracker':['भारत के चुनावी वादों का हिसाब','ভারতের নির্বাচনী প্রতিশ্রুতির হিসাব','இந்தியத் தேர்தல் வாக்குறுதிகள்'],
  'Track election promises, check the evidence and compare political parties across India.':['चुनावी वादों की प्रगति देखें, सबूत जाँचें और राजनीतिक दलों की तुलना करें।','নির্বাচনী প্রতিশ্রুতির অগ্রগতি দেখুন, প্রমাণ যাচাই করুন ও দলের তুলনা করুন।','வாக்குறுதிகளின் முன்னேற்றத்தைக் காணுங்கள், ஆதாரங்களைச் சரிபார்த்து கட்சிகளை ஒப்பிடுங்கள்.'],
  Search:['खोजें','খুঁজুন','தேடு'],
  'Search promises':['वादे खोजें','প্রতিশ্রুতি খুঁজুন','வாக்குறுதிகளைத் தேடு'],
  Explore:['विषय','বিষয়','தலைப்புகள்'],
  Agriculture:['कृषि','কৃষি','வேளாண்மை'], Education:['शिक्षा','শিক্ষা','கல்வி'],
  Employment:['रोज़गार','কর্মসংস্থান','வேலைவாய்ப்பு'], Health:['स्वास्थ्य','স্বাস্থ্য','சுகாதாரம்'],
  'Total promises':['कुल वादे','মোট প্রতিশ্রুতি','மொத்தம்'],
  Fulfilled:['पूरा हुआ','পূরণ হয়েছে','நிறைவேறியது'],
  'Partially Fulfilled':['आंशिक रूप से पूरा','আংশিক পূরণ','பகுதி நிறைவு'],
  'In Progress':['काम जारी','কাজ চলছে','நடைபெறுகிறது'],
  Pending:['लंबित','অপেক্ষাধীন','நிலுவை'],
  Unverifiable:['पुष्टि संभव नहीं','যাচাই অসম্ভব','சரிபார்க்க இயலாது'],
  Broken:['वादा टूटा','কথা রাখা হয়নি','மீறப்பட்டது'],
  'Latest promises':['हाल के वादे','সাম্প্রতিক প্রতিশ্রুতি','புதிய வாக்குறுதிகள்'],
  'Political parties':['राजनीतिक दल','রাজনৈতিক দল','அரசியல் கட்சிகள்'],
  'View all':['सभी देखें','সব দেখুন','அனைத்தும்'],
  'Explore the India map':['भारत का नक्शा देखें','ভারতের মানচিত্র দেখুন','இந்திய வரைபடம்'],
  'View insights':['विश्लेषण देखें','বিশ্লেষণ দেখুন','பகுப்பாய்வு'],
  'Compare promise fulfillment by state, year and party.':['राज्य, वर्ष और दल के अनुसार तुलना करें।','রাজ্য, বছর ও দল অনুসারে তুলনা করুন।','மாநிலம், ஆண்டு மற்றும் கட்சி வாரியாக ஒப்பிடுங்கள்.'],
  'Election Promises':['चुनावी वादे','নির্বাচনী প্রতিশ্রুতি','தேர்தல் வாக்குறுதிகள்'],
  'Election Manifestos':['चुनावी घोषणापत्र','নির্বাচনী ইশতেহার','தேர்தல் அறிக்கைகள்'],
  'Compare Parties':['दलों की तुलना','দলের তুলনা','கட்சிகளை ஒப்பிடுக'],
  'Promise tracker':['वादों का हिसाब','প্রতিশ্রুতির হিসাব','வாக்குறுதி கண்காணிப்பு'],
  'General chat':['सामान्य बातचीत','সাধারণ আলোচনা','பொது உரையாடல்'],
  'Ask a manifesto':['घोषणापत्र से पूछें','ইশতেহার থেকে জানুন','அறிக்கை பற்றிக் கேள்'],
  'Ask about election promises':['चुनावी वादों पर सवाल पूछें','নির্বাচনী প্রতিশ্রুতি নিয়ে প্রশ্ন করুন','வாக்குறுதிகள் குறித்துக் கேளுங்கள்'],
  'What would you like to know?':['आप क्या जानना चाहते हैं?','কী জানতে চান?','என்ன தெரிந்துகொள்ள விரும்புகிறீர்கள்?'],
  'Ask VaadaBot…':['सवाल लिखें…','প্রশ্ন লিখুন…','கேள்வியை எழுதுங்கள்…'],
  'Select a manifesto':['घोषणापत्र चुनें','ইশতেহার বাছুন','அறிக்கையைத் தேர்ந்தெடுக்கவும்'],
  'Clear chat':['बातचीत मिटाएँ','কথোপকথন মুছুন','உரையாடலை அழி'],
  Listen:['सुनें','শুনুন','கேளுங்கள்'], Stop:['रोकें','থামুন','நிறுத்து'],
  Dictate:['बोलें','বলুন','பேசுங்கள்'], Send:['भेजें','পাঠান','அனுப்பு'],
  'Explain simply':['सरल भाषा में समझाएँ','সহজ ভাষায় বোঝান','எளிமையாக விளக்கவும்'],
  'AI explanation · Check the original wording':['AI का सार · मूल वादा जाँचें','AI ব্যাখ্যা · মূল বক্তব্য যাচাই করুন','AI விளக்கம் · மூலத்தைச் சரிபார்க்கவும்'],
  'All Parties':['सभी दल','সব দল','எல்லா கட்சிகளும்'],
  'All Categories':['सभी विषय','সব বিষয়','அனைத்து தலைப்புகள்'],
  'All Statuses':['सभी स्थितियाँ','সব অবস্থা','அனைத்து நிலைகள்'],
  'Search parties':['दल खोजें','দল খুঁজুন','கட்சிகளைத் தேடு'],
  'National parties':['राष्ट्रीय दल','জাতীয় দল','தேசியக் கட்சிகள்'],
  'State parties':['राज्य के दल','রাজ্য দল','மாநிலக் கட்சிகள்'],
  'All parties':['सभी दल','সব দল','அனைத்தும்'],
  National:['राष्ट्रीय','জাতীয়','தேசிய'], State:['राज्य','রাজ্য','மாநில'],
  Reset:['रीसेट','পুনরায় শুরু','மீட்டமை'],
  'India map':['भारत का नक्शा','ভারতের মানচিত্র','இந்திய வரைபடம்'],
  'Party rankings':['दल रैंकिंग','দলের ক্রম','கட்சி தரவரிசை'],
  'Election comparison':['चुनावों की तुलना','নির্বাচনের তুলনা','தேர்தல் ஒப்பீடு'],
  'Promise changes':['वादों में बदलाव','প্রতিশ্রুতির পরিবর্তন','வாக்குறுதி மாற்றங்கள்'],
};
const defaults = {lang:'en',size:100,lite:false};
export const translate = (lang, key) => phrases[key]?.[Object.keys(languages).indexOf(lang)-1] || key;
const Reading = createContext({...defaults,t:key=>key});
export const useReading = () => useContext(Reading);
export function ReadingProvider({children}) {
  const [prefs,setPrefs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('vt.reading'));
      if (saved && Object.hasOwn(languages,saved.lang) && [100,115,130].includes(saved.size)) return saved;
    } catch {}
    return {...defaults,lite:!!navigator.connection?.saveData};
  });
  useEffect(() => {
    const html = document.documentElement;
    html.lang = prefs.lang;
    html.style.fontSize = prefs.size + '%';
    html.dataset.size = prefs.size;
    html.classList.toggle('lite', prefs.lite);
    try { localStorage.setItem('vt.reading',JSON.stringify(prefs)); } catch {}
  },[prefs]);
  return <Reading.Provider value={{...prefs,t:key=>translate(prefs.lang,key),change:values=>setPrefs(old=>({...old,...values}))}}>
    {children}
  </Reading.Provider>;
}
