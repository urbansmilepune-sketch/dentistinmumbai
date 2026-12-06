-- Translated built-in consent templates (6 Dec 2026).
-- Adds Hindi, Marathi, Kannada, Telugu, Tamil, Bengali and Punjabi versions of
-- the six built-in English consent forms, so the Send page offers those languages.
-- AI translations: the English template stays the reference, and a dentist or
-- lawyer who reads each language should check the wording before use.
-- Safe to run more than once: a row is added only when that form has no
-- built-in template in that language yet. Nothing is changed or deleted.

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'anaesthesia', $ct$लोकल एनेस्थीसिया (सुन्न करने का इंजेक्शन) सहमति पत्र$ct$, $ct$मैं अपनी दंत प्रक्रिया के लिए लोकल एनेस्थीसिया (सुन्न करने का इंजेक्शन) दिए जाने के लिए सहमति देता/देती हूँ।

मैं समझता/समझती हूँ कि:
- इंजेक्शन से थोड़ी देर चुभन या दबाव महसूस हो सकता है
- इंजेक्शन के बाद 2-4 घंटे तक सुन्नपन रहेगा
- सुन्नपन खत्म होने तक मुझे गरम चीज़ें खाने-पीने से बचना चाहिए
- कभी-कभी इंजेक्शन की जगह पर नील पड़ सकता है
- मैंने अपनी सभी एलर्जी, सुन्न करने की दवा से हुई किसी प्रतिक्रिया सहित, बता दी हैं

मैं पुष्टि करता/करती हूँ कि मैं गर्भवती नहीं हूँ और मुझे पहले कभी लोकल एनेस्थीसिया से कोई बुरी प्रतिक्रिया नहीं हुई है।$ct$, true, true, false, 'hi', 'anaesthesia'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'anaesthesia' and language = 'hi');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'extraction', $ct$दाँत निकालने का सहमति पत्र$ct$, $ct$मैं, नीचे हस्ताक्षर करने वाला/वाली, अपने दंत चिकित्सक की सलाह के अनुसार दाँत/दाँतों को निकालने के लिए सहमति देता/देती हूँ।

मैं समझता/समझती हूँ कि:
- लोकल एनेस्थीसिया दिया जाएगा, जिससे कुछ समय के लिए सुन्नपन हो सकता है
- दाँत निकालने के बाद खून आना, सूजन और हल्का दर्द होना सामान्य है
- मुझे बताए गए ऑपरेशन के बाद के सभी निर्देशों का पालन करना होगा
- कभी-कभी ड्राई सॉकेट, संक्रमण या नस में संवेदनशीलता हो सकती है
- मुझे 24-48 घंटे तक धूम्रपान, शराब और सख्त खाने से बचना चाहिए

मैं पुष्टि करता/करती हूँ कि मैंने अपनी सभी बीमारियाँ, एलर्जी और दवाइयाँ बता दी हैं।
मुझे प्रश्न पूछने का अवसर दिया गया और उनके संतोषजनक उत्तर मिले हैं।$ct$, true, true, false, 'hi', 'extraction'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'extraction' and language = 'hi');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'implant', $ct$डेंटल इम्प्लांट सहमति पत्र$ct$, $ct$मैं अपने दंत चिकित्सक से हुई चर्चा के अनुसार डेंटल इम्प्लांट लगवाने के लिए सहमति देता/देती हूँ।

मैं समझता/समझती हूँ कि:
- इम्प्लांट लगाना एक सर्जिकल प्रक्रिया है जो लोकल एनेस्थीसिया में की जाती है
- अंतिम क्राउन लगाने से पहले 3-6 महीने भरने (हीलिंग) का समय ज़रूरी है
- धूम्रपान से इम्प्लांट की सफलता काफी कम हो जाती है
- सफलता हड्डी की गुणवत्ता, मुँह की सफाई और स्वास्थ्य पर निर्भर करती है
- अतिरिक्त प्रक्रियाओं (बोन ग्राफ्ट, साइनस लिफ्ट) की ज़रूरत पड़ सकती है
- कभी-कभी इम्प्लांट विफल हो सकता है और उसे बदलना पड़ सकता है

मैं पुष्टि करता/करती हूँ कि मुझे अनियंत्रित डायबिटीज़, खून की बीमारी या हड्डी की बीमारी नहीं है।$ct$, true, true, false, 'hi', 'implant'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'implant' and language = 'hi');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'orthodontic', $ct$ऑर्थोडॉन्टिक उपचार (ब्रेसेस) सहमति पत्र$ct$, $ct$मैं योजना के अनुसार ऑर्थोडॉन्टिक उपचार (ब्रेसेस/अलाइनर) के लिए सहमति देता/देती हूँ।

मैं समझता/समझती हूँ कि:
- उपचार में औसतन 12-24 महीने लगते हैं
- हर 4-6 हफ्ते में नियमित एडजस्टमेंट के लिए आना ज़रूरी है
- उपचार के दौरान मुँह की सफाई बहुत ध्यान से रखनी होगी
- हर एडजस्टमेंट के बाद 2-3 दिन तक दाँतों में दर्द हो सकता है
- परिणाम बनाए रखने के लिए उपचार के बाद रिटेनर पहनना ज़रूरी है
- निर्देशों का पालन न करने से उपचार के परिणाम पर असर पड़ेगा

मैं सभी तय अपॉइंटमेंट पर आने के लिए प्रतिबद्ध हूँ।$ct$, true, true, false, 'hi', 'orthodontic'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'orthodontic' and language = 'hi');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'rct', $ct$रूट कैनाल उपचार सहमति पत्र$ct$, $ct$मैं सुझाए गए दाँत पर रूट कैनाल उपचार (एंडोडॉन्टिक थेरेपी) के लिए सहमति देता/देती हूँ।

मैं समझता/समझती हूँ कि:
- उपचार पूरा करने के लिए कई बार आना पड़ सकता है
- लोकल एनेस्थीसिया दिया जाएगा; दो विज़िट के बीच हल्की तकलीफ सामान्य है
- दाँत की सुरक्षा के लिए उपचार के बाद कैप (क्राउन) लगवाने की सलाह दी जाती है
- कभी-कभी दाँत पर उपचार का असर नहीं होता और उसे निकालना पड़ सकता है
- उपचार के दौरान और बाद में एक्स-रे ज़रूरी हैं

मैं पुष्टि करता/करती हूँ कि मैंने अपना पूरा मेडिकल इतिहास और दवाइयाँ बता दी हैं।$ct$, true, true, false, 'hi', 'rct'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'rct' and language = 'hi');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'surgery', $ct$मुँह की सर्जरी (ओरल सर्जरी) सहमति पत्र$ct$, $ct$मैं अपने दंत चिकित्सक/ओरल सर्जन द्वारा सुझाई गई मुँह की सर्जरी के लिए सहमति देता/देती हूँ।

मैं समझता/समझती हूँ कि:
- प्रक्रिया लोकल/जनरल एनेस्थीसिया में की जाएगी
- सर्जरी के बाद सूजन, नील पड़ना और तकलीफ होना अपेक्षित है
- सर्जरी के बाद के निर्देशों का सख्ती से पालन करना होगा
- ज़रूरत के अनुसार एंटीबायोटिक और दर्द की दवा दी जाएगी
- अगर बेहोशी/नींद की दवा (सेडेशन) दी जाती है तो घर जाने के लिए मुझे किसी साथी की व्यवस्था करनी होगी

मैंने खून पतला करने वाली दवाओं और सप्लीमेंट सहित अपनी सभी दवाइयाँ बता दी हैं।$ct$, true, true, false, 'hi', 'surgery'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'surgery' and language = 'hi');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'anaesthesia', $ct$स्थानिक भूल (लोकल अनेस्थेशिया) संमती पत्र$ct$, $ct$माझ्या दंत उपचारासाठी स्थानिक भूल (बधिर करण्याचे इंजेक्शन) देण्यास मी संमती देतो/देते.

मला समजले आहे की:
- इंजेक्शनमुळे थोडा वेळ टोचल्यासारखे किंवा दाब जाणवू शकतो
- इंजेक्शननंतर 2-4 तास बधिरपणा राहील
- बधिरपणा जाईपर्यंत गरम पदार्थ खाणे-पिणे टाळावे
- क्वचित इंजेक्शनच्या जागी काळेनिळे होऊ शकते
- भुलीच्या औषधाच्या प्रतिक्रियेसह माझ्या सर्व ॲलर्जी मी सांगितल्या आहेत

मी पुष्टी करतो/करते की मी गर्भवती नाही आणि मला यापूर्वी स्थानिक भुलीची कोणतीही वाईट प्रतिक्रिया झालेली नाही.$ct$, true, true, false, 'mr', 'anaesthesia'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'anaesthesia' and language = 'mr');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'extraction', $ct$दात काढण्याचे संमती पत्र$ct$, $ct$मी, खाली सही करणारा/करणारी, माझ्या दंतवैद्यांनी सुचवल्याप्रमाणे दात काढण्यास संमती देतो/देते.

मला समजले आहे की:
- स्थानिक भूल दिली जाईल, ज्यामुळे काही काळ बधिरपणा राहू शकतो
- दात काढल्यानंतर रक्त येणे, सूज आणि हलके दुखणे सामान्य आहे
- दिलेल्या सर्व शस्त्रक्रियेनंतरच्या सूचनांचे मला पालन करावे लागेल
- क्वचित ड्राय सॉकेट, संसर्ग किंवा मज्जातंतूची संवेदनशीलता होऊ शकते
- 24-48 तास धूम्रपान, दारू आणि कडक पदार्थ टाळावेत

मी पुष्टी करतो/करते की माझे सर्व आजार, ॲलर्जी आणि औषधे मी सांगितली आहेत.
मला प्रश्न विचारण्याची संधी मिळाली आणि त्यांची समाधानकारक उत्तरे मिळाली आहेत.$ct$, true, true, false, 'mr', 'extraction'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'extraction' and language = 'mr');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'implant', $ct$डेंटल इम्प्लांट संमती पत्र$ct$, $ct$माझ्या दंतवैद्यांशी झालेल्या चर्चेनुसार डेंटल इम्प्लांट बसवण्यास मी संमती देतो/देते.

मला समजले आहे की:
- इम्प्लांट बसवणे ही स्थानिक भूल देऊन केली जाणारी शस्त्रक्रिया आहे
- अंतिम क्राउन बसवण्यापूर्वी 3-6 महिने बरे होण्याचा काळ आवश्यक आहे
- धूम्रपानामुळे इम्प्लांट यशस्वी होण्याची शक्यता खूप कमी होते
- यश हाडांची गुणवत्ता, तोंडाची स्वच्छता आणि आरोग्यावर अवलंबून असते
- अतिरिक्त प्रक्रिया (बोन ग्राफ्ट, सायनस लिफ्ट) लागू शकतात
- क्वचित इम्प्लांट अयशस्वी होऊन बदलावा लागू शकतो

मी पुष्टी करतो/करते की मला अनियंत्रित मधुमेह, रक्ताचे आजार किंवा हाडांचे आजार नाहीत.$ct$, true, true, false, 'mr', 'implant'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'implant' and language = 'mr');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'orthodontic', $ct$ऑर्थोडॉन्टिक उपचार (ब्रेसेस) संमती पत्र$ct$, $ct$ठरवलेल्या योजनेनुसार ऑर्थोडॉन्टिक उपचारास (ब्रेसेस/अलाइनर) मी संमती देतो/देते.

मला समजले आहे की:
- उपचाराला सरासरी 12-24 महिने लागतात
- दर 4-6 आठवड्यांनी नियमित ॲडजस्टमेंटसाठी येणे बंधनकारक आहे
- उपचारादरम्यान तोंडाची स्वच्छता अतिशय काळजीपूर्वक राखावी लागेल
- प्रत्येक ॲडजस्टमेंटनंतर 2-3 दिवस दात दुखू शकतात
- परिणाम टिकवण्यासाठी उपचारानंतर रिटेनर घालणे आवश्यक आहे
- सूचनांचे पालन न केल्यास उपचाराच्या परिणामावर परिणाम होईल

सर्व ठरलेल्या भेटींना उपस्थित राहण्याची मी जबाबदारी घेतो/घेते.$ct$, true, true, false, 'mr', 'orthodontic'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'orthodontic' and language = 'mr');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'rct', $ct$रूट कॅनाल उपचार संमती पत्र$ct$, $ct$सुचवलेल्या दातावर रूट कॅनाल उपचार (एंडोडॉन्टिक थेरपी) करण्यास मी संमती देतो/देते.

मला समजले आहे की:
- उपचार पूर्ण करण्यासाठी अनेक भेटी लागू शकतात
- स्थानिक भूल दिली जाईल; दोन भेटींच्या दरम्यान थोडा त्रास होणे सामान्य आहे
- दाताच्या संरक्षणासाठी उपचारानंतर कॅप (क्राउन) बसवण्याचा सल्ला दिला जातो
- क्वचित दात उपचाराला प्रतिसाद देत नाही आणि तो काढावा लागू शकतो
- उपचारादरम्यान आणि नंतर एक्स-रे आवश्यक आहेत

मी पुष्टी करतो/करते की माझा संपूर्ण वैद्यकीय इतिहास आणि औषधे मी सांगितली आहेत.$ct$, true, true, false, 'mr', 'rct'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'rct' and language = 'mr');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'surgery', $ct$तोंडाची शस्त्रक्रिया (ओरल सर्जरी) संमती पत्र$ct$, $ct$माझ्या दंतवैद्य/ओरल सर्जन यांनी सुचवलेल्या तोंडाच्या शस्त्रक्रियेस मी संमती देतो/देते.

मला समजले आहे की:
- ही प्रक्रिया स्थानिक/पूर्ण भूल देऊन केली जाईल
- शस्त्रक्रियेनंतर सूज, काळेनिळे होणे आणि त्रास अपेक्षित आहे
- शस्त्रक्रियेनंतरच्या सूचनांचे काटेकोर पालन करावे लागेल
- गरजेनुसार अँटिबायोटिक्स आणि वेदनाशामक औषधे दिली जातील
- गुंगीचे औषध (सेडेशन) दिल्यास घरी जाण्यासाठी सोबतीची व्यवस्था मला करावी लागेल

रक्त पातळ करणारी औषधे आणि सप्लिमेंट्ससह माझी सर्व औषधे मी सांगितली आहेत.$ct$, true, true, false, 'mr', 'surgery'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'surgery' and language = 'mr');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'anaesthesia', $ct$ಲೋಕಲ್ ಅನಸ್ತೇಷಿಯಾ (ಮರಗಟ್ಟುವ ಚುಚ್ಚುಮದ್ದು) ಒಪ್ಪಿಗೆ ಪತ್ರ$ct$, $ct$ನನ್ನ ದಂತ ಚಿಕಿತ್ಸೆಗಾಗಿ ಲೋಕಲ್ ಅನಸ್ತೇಷಿಯಾ (ಮರಗಟ್ಟುವ ಚುಚ್ಚುಮದ್ದು) ನೀಡಲು ನಾನು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ.

ನಾನು ಈ ಕೆಳಗಿನವುಗಳನ್ನು ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದೇನೆ:
- ಚುಚ್ಚುಮದ್ದಿನಿಂದ ಸ್ವಲ್ಪ ಹೊತ್ತು ಚುಚ್ಚಿದಂತೆ ಅಥವಾ ಒತ್ತಡ ಅನಿಸಬಹುದು
- ಚುಚ್ಚುಮದ್ದಿನ ನಂತರ 2-4 ಗಂಟೆಗಳ ಕಾಲ ಮರಗಟ್ಟುವಿಕೆ ಇರುತ್ತದೆ
- ಮರಗಟ್ಟುವಿಕೆ ಹೋಗುವವರೆಗೆ ಬಿಸಿ ಪದಾರ್ಥಗಳನ್ನು ತಿನ್ನುವುದು/ಕುಡಿಯುವುದನ್ನು ತಪ್ಪಿಸಬೇಕು
- ಅಪರೂಪವಾಗಿ ಚುಚ್ಚುಮದ್ದಿನ ಜಾಗದಲ್ಲಿ ಕಪ್ಪು-ನೀಲಿ ಗುರುತು ಆಗಬಹುದು
- ಮರಗಟ್ಟುವ ಔಷಧಿಗೆ ಆದ ಪ್ರತಿಕ್ರಿಯೆಗಳೂ ಸೇರಿದಂತೆ ನನ್ನ ಎಲ್ಲಾ ಅಲರ್ಜಿಗಳನ್ನು ನಾನು ತಿಳಿಸಿದ್ದೇನೆ

ನಾನು ಗರ್ಭಿಣಿಯಲ್ಲ ಮತ್ತು ಹಿಂದೆ ಲೋಕಲ್ ಅನಸ್ತೇಷಿಯಾದಿಂದ ಯಾವುದೇ ಕೆಟ್ಟ ಪ್ರತಿಕ್ರಿಯೆ ಆಗಿಲ್ಲ ಎಂದು ದೃಢೀಕರಿಸುತ್ತೇನೆ.$ct$, true, true, false, 'kn', 'anaesthesia'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'anaesthesia' and language = 'kn');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'extraction', $ct$ಹಲ್ಲು ಕೀಳುವ ಒಪ್ಪಿಗೆ ಪತ್ರ$ct$, $ct$ಕೆಳಗೆ ಸಹಿ ಮಾಡಿರುವ ನಾನು, ನನ್ನ ದಂತ ವೈದ್ಯರ ಸಲಹೆಯಂತೆ ಹಲ್ಲು/ಹಲ್ಲುಗಳನ್ನು ಕೀಳಲು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ.

ನಾನು ಈ ಕೆಳಗಿನವುಗಳನ್ನು ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದೇನೆ:
- ಲೋಕಲ್ ಅನಸ್ತೇಷಿಯಾ ನೀಡಲಾಗುವುದು, ಇದರಿಂದ ತಾತ್ಕಾಲಿಕವಾಗಿ ಮರಗಟ್ಟುವಿಕೆ ಆಗಬಹುದು
- ಹಲ್ಲು ಕಿತ್ತ ನಂತರ ರಕ್ತಸ್ರಾವ, ಊತ ಮತ್ತು ಸ್ವಲ್ಪ ನೋವು ಸಾಮಾನ್ಯ
- ನೀಡಿದ ಶಸ್ತ್ರಚಿಕಿತ್ಸೆಯ ನಂತರದ ಎಲ್ಲಾ ಸೂಚನೆಗಳನ್ನು ನಾನು ಪಾಲಿಸಬೇಕು
- ಅಪರೂಪವಾಗಿ ಡ್ರೈ ಸಾಕೆಟ್, ಸೋಂಕು ಅಥವಾ ನರದ ಸಂವೇದನೆ ಆಗಬಹುದು
- 24-48 ಗಂಟೆಗಳ ಕಾಲ ಧೂಮಪಾನ, ಮದ್ಯ ಮತ್ತು ಗಟ್ಟಿ ಆಹಾರವನ್ನು ತಪ್ಪಿಸಬೇಕು

ನನ್ನ ಎಲ್ಲಾ ಕಾಯಿಲೆಗಳು, ಅಲರ್ಜಿಗಳು ಮತ್ತು ಔಷಧಿಗಳನ್ನು ತಿಳಿಸಿದ್ದೇನೆ ಎಂದು ದೃಢೀಕರಿಸುತ್ತೇನೆ.
ಪ್ರಶ್ನೆ ಕೇಳಲು ನನಗೆ ಅವಕಾಶ ನೀಡಲಾಗಿದೆ ಮತ್ತು ಅವುಗಳಿಗೆ ತೃಪ್ತಿಕರ ಉತ್ತರ ಸಿಕ್ಕಿದೆ.$ct$, true, true, false, 'kn', 'extraction'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'extraction' and language = 'kn');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'implant', $ct$ಡೆಂಟಲ್ ಇಂಪ್ಲಾಂಟ್ ಒಪ್ಪಿಗೆ ಪತ್ರ$ct$, $ct$ನನ್ನ ದಂತ ವೈದ್ಯರೊಂದಿಗೆ ಚರ್ಚಿಸಿದಂತೆ ಡೆಂಟಲ್ ಇಂಪ್ಲಾಂಟ್ ಹಾಕಿಸಿಕೊಳ್ಳಲು ನಾನು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ.

ನಾನು ಈ ಕೆಳಗಿನವುಗಳನ್ನು ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದೇನೆ:
- ಇಂಪ್ಲಾಂಟ್ ಹಾಕುವುದು ಲೋಕಲ್ ಅನಸ್ತೇಷಿಯಾದಲ್ಲಿ ಮಾಡುವ ಶಸ್ತ್ರಚಿಕಿತ್ಸೆ
- ಅಂತಿಮ ಕ್ರೌನ್ ಹಾಕುವ ಮೊದಲು 3-6 ತಿಂಗಳು ಗುಣವಾಗುವ ಸಮಯ ಬೇಕು
- ಧೂಮಪಾನದಿಂದ ಇಂಪ್ಲಾಂಟ್ ಯಶಸ್ಸಿನ ಸಾಧ್ಯತೆ ಬಹಳ ಕಡಿಮೆಯಾಗುತ್ತದೆ
- ಯಶಸ್ಸು ಮೂಳೆಯ ಗುಣಮಟ್ಟ, ಬಾಯಿಯ ಸ್ವಚ್ಛತೆ ಮತ್ತು ಆರೋಗ್ಯದ ಮೇಲೆ ಅವಲಂಬಿತವಾಗಿದೆ
- ಹೆಚ್ಚುವರಿ ಪ್ರಕ್ರಿಯೆಗಳು (ಬೋನ್ ಗ್ರಾಫ್ಟ್, ಸೈನಸ್ ಲಿಫ್ಟ್) ಬೇಕಾಗಬಹುದು
- ಅಪರೂಪವಾಗಿ ಇಂಪ್ಲಾಂಟ್ ವಿಫಲವಾಗಿ ಬದಲಿಸಬೇಕಾಗಬಹುದು

ನನಗೆ ನಿಯಂತ್ರಣದಲ್ಲಿಲ್ಲದ ಮಧುಮೇಹ, ರಕ್ತದ ಕಾಯಿಲೆ ಅಥವಾ ಮೂಳೆಯ ಕಾಯಿಲೆ ಇಲ್ಲ ಎಂದು ದೃಢೀಕರಿಸುತ್ತೇನೆ.$ct$, true, true, false, 'kn', 'implant'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'implant' and language = 'kn');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'orthodontic', $ct$ಆರ್ಥೊಡಾಂಟಿಕ್ ಚಿಕಿತ್ಸೆ (ಬ್ರೇಸಸ್) ಒಪ್ಪಿಗೆ ಪತ್ರ$ct$, $ct$ಯೋಜಿಸಿದಂತೆ ಆರ್ಥೊಡಾಂಟಿಕ್ ಚಿಕಿತ್ಸೆಗೆ (ಬ್ರೇಸಸ್/ಅಲೈನರ್) ನಾನು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ.

ನಾನು ಈ ಕೆಳಗಿನವುಗಳನ್ನು ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದೇನೆ:
- ಚಿಕಿತ್ಸೆಗೆ ಸರಾಸರಿ 12-24 ತಿಂಗಳು ಬೇಕಾಗುತ್ತದೆ
- ಪ್ರತಿ 4-6 ವಾರಗಳಿಗೊಮ್ಮೆ ಹೊಂದಾಣಿಕೆಗಾಗಿ ಬರುವುದು ಕಡ್ಡಾಯ
- ಚಿಕಿತ್ಸೆಯ ಅವಧಿಯಲ್ಲಿ ಬಾಯಿಯ ಸ್ವಚ್ಛತೆಯನ್ನು ಬಹಳ ಎಚ್ಚರಿಕೆಯಿಂದ ಕಾಪಾಡಬೇಕು
- ಪ್ರತಿ ಹೊಂದಾಣಿಕೆಯ ನಂತರ 2-3 ದಿನ ಹಲ್ಲು ನೋಯಬಹುದು
- ಫಲಿತಾಂಶ ಉಳಿಸಿಕೊಳ್ಳಲು ಚಿಕಿತ್ಸೆಯ ನಂತರ ರಿಟೇನರ್ ಧರಿಸಬೇಕು
- ಸೂಚನೆಗಳನ್ನು ಪಾಲಿಸದಿದ್ದರೆ ಚಿಕಿತ್ಸೆಯ ಫಲಿತಾಂಶದ ಮೇಲೆ ಪರಿಣಾಮ ಬೀರುತ್ತದೆ

ಎಲ್ಲಾ ನಿಗದಿತ ಭೇಟಿಗಳಿಗೆ ಹಾಜರಾಗುವುದಾಗಿ ನಾನು ಮಾತು ಕೊಡುತ್ತೇನೆ.$ct$, true, true, false, 'kn', 'orthodontic'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'orthodontic' and language = 'kn');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'rct', $ct$ರೂಟ್ ಕೆನಾಲ್ ಚಿಕಿತ್ಸೆ ಒಪ್ಪಿಗೆ ಪತ್ರ$ct$, $ct$ಸೂಚಿಸಿದ ಹಲ್ಲಿಗೆ ರೂಟ್ ಕೆನಾಲ್ ಚಿಕಿತ್ಸೆ (ಎಂಡೊಡಾಂಟಿಕ್ ಥೆರಪಿ) ಮಾಡಲು ನಾನು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ.

ನಾನು ಈ ಕೆಳಗಿನವುಗಳನ್ನು ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದೇನೆ:
- ಚಿಕಿತ್ಸೆ ಪೂರ್ಣಗೊಳಿಸಲು ಹಲವು ಭೇಟಿಗಳು ಬೇಕಾಗಬಹುದು
- ಲೋಕಲ್ ಅನಸ್ತೇಷಿಯಾ ಬಳಸಲಾಗುವುದು; ಭೇಟಿಗಳ ನಡುವೆ ಸ್ವಲ್ಪ ಅಸ್ವಸ್ಥತೆ ಸಾಮಾನ್ಯ
- ಹಲ್ಲನ್ನು ರಕ್ಷಿಸಲು ಚಿಕಿತ್ಸೆಯ ನಂತರ ಕ್ಯಾಪ್ (ಕ್ರೌನ್) ಹಾಕಿಸಲು ಸಲಹೆ ನೀಡಲಾಗುತ್ತದೆ
- ಅಪರೂಪವಾಗಿ ಹಲ್ಲು ಚಿಕಿತ್ಸೆಗೆ ಸ್ಪಂದಿಸದೆ ಅದನ್ನು ಕೀಳಬೇಕಾಗಬಹುದು
- ಚಿಕಿತ್ಸೆಯ ಸಮಯದಲ್ಲಿ ಮತ್ತು ನಂತರ ಎಕ್ಸ್-ರೇ ಅಗತ್ಯ

ನನ್ನ ಸಂಪೂರ್ಣ ವೈದ್ಯಕೀಯ ಇತಿಹಾಸ ಮತ್ತು ಔಷಧಿಗಳನ್ನು ತಿಳಿಸಿದ್ದೇನೆ ಎಂದು ದೃಢೀಕರಿಸುತ್ತೇನೆ.$ct$, true, true, false, 'kn', 'rct'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'rct' and language = 'kn');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'surgery', $ct$ಬಾಯಿಯ ಶಸ್ತ್ರಚಿಕಿತ್ಸೆ (ಓರಲ್ ಸರ್ಜರಿ) ಒಪ್ಪಿಗೆ ಪತ್ರ$ct$, $ct$ನನ್ನ ದಂತ ವೈದ್ಯರು/ಓರಲ್ ಸರ್ಜನ್ ಸೂಚಿಸಿದ ಬಾಯಿಯ ಶಸ್ತ್ರಚಿಕಿತ್ಸೆಗೆ ನಾನು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ.

ನಾನು ಈ ಕೆಳಗಿನವುಗಳನ್ನು ಅರ್ಥಮಾಡಿಕೊಂಡಿದ್ದೇನೆ:
- ಪ್ರಕ್ರಿಯೆಯನ್ನು ಲೋಕಲ್/ಜನರಲ್ ಅನಸ್ತೇಷಿಯಾದಲ್ಲಿ ಮಾಡಲಾಗುವುದು
- ಶಸ್ತ್ರಚಿಕಿತ್ಸೆಯ ನಂತರ ಊತ, ಕಪ್ಪು-ನೀಲಿ ಗುರುತು ಮತ್ತು ಅಸ್ವಸ್ಥತೆ ನಿರೀಕ್ಷಿತ
- ಶಸ್ತ್ರಚಿಕಿತ್ಸೆಯ ನಂತರದ ಸೂಚನೆಗಳನ್ನು ಕಟ್ಟುನಿಟ್ಟಾಗಿ ಪಾಲಿಸಬೇಕು
- ಅಗತ್ಯವಿದ್ದಂತೆ ಆಂಟಿಬಯೋಟಿಕ್ ಮತ್ತು ನೋವು ನಿವಾರಕಗಳನ್ನು ನೀಡಲಾಗುವುದು
- ಸೆಡೇಶನ್ (ನಿದ್ರಾಜನಕ) ನೀಡಿದರೆ ಮನೆಗೆ ಹೋಗಲು ಜೊತೆಗಾರರ ವ್ಯವಸ್ಥೆ ನಾನು ಮಾಡಬೇಕು

ರಕ್ತ ತೆಳುಗೊಳಿಸುವ ಔಷಧಿಗಳು ಮತ್ತು ಪೂರಕಗಳು ಸೇರಿದಂತೆ ನನ್ನ ಎಲ್ಲಾ ಔಷಧಿಗಳನ್ನು ತಿಳಿಸಿದ್ದೇನೆ.$ct$, true, true, false, 'kn', 'surgery'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'surgery' and language = 'kn');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'anaesthesia', $ct$లోకల్ అనస్తీషియా (మొద్దుబారే ఇంజెక్షన్) అంగీకార పత్రం$ct$, $ct$నా దంత చికిత్స కోసం లోకల్ అనస్తీషియా (మొద్దుబారే ఇంజెక్షన్) ఇవ్వడానికి నేను అంగీకరిస్తున్నాను.

నాకు ఈ క్రింది విషయాలు అర్థమయ్యాయి:
- ఇంజెక్షన్ వల్ల కొద్దిసేపు గుచ్చినట్లు లేదా ఒత్తిడిగా అనిపించవచ్చు
- ఇంజెక్షన్ తర్వాత 2-4 గంటల పాటు మొద్దుబారి ఉంటుంది
- మొద్దుబారడం తగ్గే వరకు వేడి పదార్థాలు తినడం/తాగడం మానుకోవాలి
- అరుదుగా ఇంజెక్షన్ చేసిన చోట కమిలినట్లు అవ్వవచ్చు
- మొద్దుబారే మందుకు వచ్చిన ప్రతిచర్యలతో సహా నా అన్ని అలర్జీలను నేను తెలియజేశాను

నేను గర్భవతిని కాదని మరియు గతంలో లోకల్ అనస్తీషియా వల్ల నాకు ఎలాంటి చెడు ప్రతిచర్య రాలేదని నిర్ధారిస్తున్నాను.$ct$, true, true, false, 'te', 'anaesthesia'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'anaesthesia' and language = 'te');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'extraction', $ct$పన్ను తీయడానికి అంగీకార పత్రం$ct$, $ct$క్రింద సంతకం చేసిన నేను, నా దంత వైద్యుల సలహా మేరకు పన్ను/పళ్ళు తీయడానికి అంగీకరిస్తున్నాను.

నాకు ఈ క్రింది విషయాలు అర్థమయ్యాయి:
- లోకల్ అనస్తీషియా ఇస్తారు, దీని వల్ల తాత్కాలికంగా మొద్దుబారవచ్చు
- పన్ను తీసిన తర్వాత రక్తం రావడం, వాపు మరియు కొద్దిగా నొప్పి సాధారణం
- ఇచ్చిన శస్త్రచికిత్స తర్వాతి సూచనలన్నీ నేను పాటించాలి
- అరుదుగా డ్రై సాకెట్, ఇన్ఫెక్షన్ లేదా నరాల సున్నితత్వం రావచ్చు
- 24-48 గంటల పాటు పొగతాగడం, మద్యం మరియు గట్టి ఆహారం మానుకోవాలి

నా అన్ని వ్యాధులు, అలర్జీలు మరియు మందులను తెలియజేశానని నిర్ధారిస్తున్నాను.
ప్రశ్నలు అడగడానికి నాకు అవకాశం ఇచ్చారు, వాటికి సంతృప్తికరమైన సమాధానాలు లభించాయి.$ct$, true, true, false, 'te', 'extraction'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'extraction' and language = 'te');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'implant', $ct$డెంటల్ ఇంప్లాంట్ అంగీకార పత్రం$ct$, $ct$నా దంత వైద్యులతో చర్చించిన విధంగా డెంటల్ ఇంప్లాంట్ పెట్టించుకోవడానికి నేను అంగీకరిస్తున్నాను.

నాకు ఈ క్రింది విషయాలు అర్థమయ్యాయి:
- ఇంప్లాంట్ పెట్టడం లోకల్ అనస్తీషియాలో చేసే శస్త్రచికిత్స
- చివరి క్రౌన్ పెట్టే ముందు 3-6 నెలలు మానడానికి సమయం అవసరం
- పొగతాగడం వల్ల ఇంప్లాంట్ విజయవంతమయ్యే అవకాశం బాగా తగ్గుతుంది
- విజయం ఎముక నాణ్యత, నోటి శుభ్రత మరియు ఆరోగ్యంపై ఆధారపడి ఉంటుంది
- అదనపు ప్రక్రియలు (బోన్ గ్రాఫ్ట్, సైనస్ లిఫ్ట్) అవసరం కావచ్చు
- అరుదుగా ఇంప్లాంట్ విఫలమై మార్చాల్సి రావచ్చు

నాకు అదుపులో లేని మధుమేహం, రక్త సంబంధిత వ్యాధులు లేదా ఎముకల వ్యాధులు లేవని నిర్ధారిస్తున్నాను.$ct$, true, true, false, 'te', 'implant'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'implant' and language = 'te');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'orthodontic', $ct$ఆర్థోడాంటిక్ చికిత్స (బ్రేసెస్) అంగీకార పత్రం$ct$, $ct$ప్రణాళిక ప్రకారం ఆర్థోడాంటిక్ చికిత్సకు (బ్రేసెస్/అలైనర్స్) నేను అంగీకరిస్తున్నాను.

నాకు ఈ క్రింది విషయాలు అర్థమయ్యాయి:
- చికిత్సకు సగటున 12-24 నెలలు పడుతుంది
- ప్రతి 4-6 వారాలకు ఒకసారి సర్దుబాటు కోసం రావడం తప్పనిసరి
- చికిత్స సమయంలో నోటి శుభ్రతను చాలా జాగ్రత్తగా పాటించాలి
- ప్రతి సర్దుబాటు తర్వాత 2-3 రోజులు పళ్ళు నొప్పిగా ఉండవచ్చు
- ఫలితం నిలిచి ఉండటానికి చికిత్స తర్వాత రిటైనర్ వేసుకోవాలి
- సూచనలు పాటించకపోతే చికిత్స ఫలితంపై ప్రభావం పడుతుంది

నిర్ణయించిన అన్ని అపాయింట్‌మెంట్లకు హాజరవుతానని నేను మాట ఇస్తున్నాను.$ct$, true, true, false, 'te', 'orthodontic'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'orthodontic' and language = 'te');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'rct', $ct$రూట్ కెనాల్ చికిత్స అంగీకార పత్రం$ct$, $ct$సూచించిన పంటికి రూట్ కెనాల్ చికిత్స (ఎండోడాంటిక్ థెరపీ) చేయడానికి నేను అంగీకరిస్తున్నాను.

నాకు ఈ క్రింది విషయాలు అర్థమయ్యాయి:
- చికిత్స పూర్తి చేయడానికి చాలాసార్లు రావాల్సి ఉండవచ్చు
- లోకల్ అనస్తీషియా ఉపయోగిస్తారు; రెండు విజిట్ల మధ్య కొద్దిగా ఇబ్బంది సాధారణం
- పంటిని రక్షించడానికి చికిత్స తర్వాత క్యాప్ (క్రౌన్) వేయించుకోవాలని సలహా ఇస్తారు
- అరుదుగా పన్ను చికిత్సకు స్పందించక దాన్ని తీయాల్సి రావచ్చు
- చికిత్స సమయంలో మరియు తర్వాత ఎక్స్-రేలు అవసరం

నా పూర్తి వైద్య చరిత్ర మరియు మందులను తెలియజేశానని నిర్ధారిస్తున్నాను.$ct$, true, true, false, 'te', 'rct'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'rct' and language = 'te');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'surgery', $ct$నోటి శస్త్రచికిత్స (ఓరల్ సర్జరీ) అంగీకార పత్రం$ct$, $ct$నా దంత వైద్యులు/ఓరల్ సర్జన్ సూచించిన నోటి శస్త్రచికిత్సకు నేను అంగీకరిస్తున్నాను.

నాకు ఈ క్రింది విషయాలు అర్థమయ్యాయి:
- ఈ ప్రక్రియను లోకల్/జనరల్ అనస్తీషియాలో చేస్తారు
- శస్త్రచికిత్స తర్వాత వాపు, కమిలిన గుర్తులు మరియు ఇబ్బంది ఉంటాయి
- శస్త్రచికిత్స తర్వాతి సూచనలను కచ్చితంగా పాటించాలి
- అవసరాన్ని బట్టి యాంటీబయాటిక్స్ మరియు నొప్పి మందులు ఇస్తారు
- సెడేషన్ (మత్తు) ఇస్తే ఇంటికి వెళ్ళడానికి తోడుగా ఎవరినైనా నేను ఏర్పాటు చేసుకోవాలి

రక్తం పలుచబడే మందులు మరియు సప్లిమెంట్లతో సహా నా అన్ని మందులను తెలియజేశాను.$ct$, true, true, false, 'te', 'surgery'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'surgery' and language = 'te');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'anaesthesia', $ct$லோக்கல் அனஸ்தீஷியா (மரத்துப்போகும் ஊசி) ஒப்புதல் படிவம்$ct$, $ct$எனது பல் சிகிச்சைக்காக லோக்கல் அனஸ்தீஷியா (மரத்துப்போகும் ஊசி) செலுத்த நான் ஒப்புதல் அளிக்கிறேன்.

பின்வருவனவற்றை நான் புரிந்துகொண்டேன்:
- ஊசியால் சிறிது நேரம் குத்துவது போன்ற உணர்வு அல்லது அழுத்தம் ஏற்படலாம்
- ஊசி போட்ட பிறகு 2-4 மணி நேரம் மரத்துப்போயிருக்கும்
- மரத்துப்போனது சரியாகும் வரை சூடான உணவு/பானங்களைத் தவிர்க்க வேண்டும்
- அரிதாக ஊசி போட்ட இடத்தில் கன்றிப்போகலாம்
- மரத்துப்போகும் மருந்துக்கு ஏற்பட்ட எதிர்வினைகள் உட்பட எனது அனைத்து ஒவ்வாமைகளையும் தெரிவித்துள்ளேன்

நான் கர்ப்பமாக இல்லை என்றும், இதற்கு முன் லோக்கல் அனஸ்தீஷியாவால் எந்த மோசமான எதிர்வினையும் ஏற்படவில்லை என்றும் உறுதிப்படுத்துகிறேன்.$ct$, true, true, false, 'ta', 'anaesthesia'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'anaesthesia' and language = 'ta');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'extraction', $ct$பல் பிடுங்குவதற்கான ஒப்புதல் படிவம்$ct$, $ct$கீழே கையொப்பமிட்ட நான், எனது பல் மருத்துவரின் பரிந்துரைப்படி பல்/பற்களைப் பிடுங்க ஒப்புதல் அளிக்கிறேன்.

பின்வருவனவற்றை நான் புரிந்துகொண்டேன்:
- லோக்கல் அனஸ்தீஷியா செலுத்தப்படும், இதனால் தற்காலிகமாக மரத்துப்போகலாம்
- பல் பிடுங்கிய பின் இரத்தம் வருதல், வீக்கம் மற்றும் லேசான வலி இயல்பானது
- கொடுக்கப்பட்ட அறுவை சிகிச்சைக்குப் பிந்தைய அனைத்து அறிவுரைகளையும் நான் பின்பற்ற வேண்டும்
- அரிதாக டிரை சாக்கெட், தொற்று அல்லது நரம்பு உணர்திறன் ஏற்படலாம்
- 24-48 மணி நேரம் புகைபிடித்தல், மது மற்றும் கடினமான உணவுகளைத் தவிர்க்க வேண்டும்

எனது அனைத்து நோய்கள், ஒவ்வாமைகள் மற்றும் மருந்துகளைத் தெரிவித்துள்ளேன் என்று உறுதிப்படுத்துகிறேன்.
கேள்விகள் கேட்க எனக்கு வாய்ப்பு அளிக்கப்பட்டது, அவற்றுக்குத் திருப்திகரமான பதில்கள் கிடைத்தன.$ct$, true, true, false, 'ta', 'extraction'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'extraction' and language = 'ta');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'implant', $ct$டென்டல் இம்ப்ளான்ட் ஒப்புதல் படிவம்$ct$, $ct$எனது பல் மருத்துவருடன் கலந்துரையாடியபடி டென்டல் இம்ப்ளான்ட் பொருத்த நான் ஒப்புதல் அளிக்கிறேன்.

பின்வருவனவற்றை நான் புரிந்துகொண்டேன்:
- இம்ப்ளான்ட் பொருத்துவது லோக்கல் அனஸ்தீஷியாவில் செய்யப்படும் அறுவை சிகிச்சை
- இறுதி கிரவுன் பொருத்தும் முன் 3-6 மாதங்கள் ஆறுவதற்கான காலம் தேவை
- புகைபிடித்தல் இம்ப்ளான்ட் வெற்றி வாய்ப்பைப் பெரிதும் குறைக்கும்
- வெற்றி எலும்பின் தரம், வாய் சுகாதாரம் மற்றும் உடல்நிலையைப் பொறுத்தது
- கூடுதல் சிகிச்சைகள் (போன் கிராஃப்ட், சைனஸ் லிஃப்ட்) தேவைப்படலாம்
- அரிதாக இம்ப்ளான்ட் தோல்வியடைந்து மாற்ற வேண்டியிருக்கலாம்

எனக்குக் கட்டுப்பாட்டில் இல்லாத சர்க்கரை நோய், இரத்தக் கோளாறுகள் அல்லது எலும்பு நோய்கள் இல்லை என்று உறுதிப்படுத்துகிறேன்.$ct$, true, true, false, 'ta', 'implant'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'implant' and language = 'ta');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'orthodontic', $ct$ஆர்த்தோடான்டிக் சிகிச்சை (பிரேஸஸ்) ஒப்புதல் படிவம்$ct$, $ct$திட்டமிட்டபடி ஆர்த்தோடான்டிக் சிகிச்சைக்கு (பிரேஸஸ்/அலைனர்) நான் ஒப்புதல் அளிக்கிறேன்.

பின்வருவனவற்றை நான் புரிந்துகொண்டேன்:
- சிகிச்சைக்குச் சராசரியாக 12-24 மாதங்கள் ஆகும்
- ஒவ்வொரு 4-6 வாரங்களுக்கு ஒருமுறை சரிசெய்தலுக்கு வருவது கட்டாயம்
- சிகிச்சையின் போது வாய் சுகாதாரத்தை மிகக் கவனமாகப் பராமரிக்க வேண்டும்
- ஒவ்வொரு சரிசெய்தலுக்குப் பிறகும் 2-3 நாட்கள் பற்கள் வலிக்கலாம்
- பலனைத் தக்கவைக்க சிகிச்சைக்குப் பின் ரிடெய்னர் அணிய வேண்டும்
- அறிவுரைகளைப் பின்பற்றாவிட்டால் சிகிச்சையின் பலன் பாதிக்கப்படும்

திட்டமிடப்பட்ட அனைத்து சந்திப்புகளுக்கும் வருவதாக நான் உறுதியளிக்கிறேன்.$ct$, true, true, false, 'ta', 'orthodontic'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'orthodontic' and language = 'ta');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'rct', $ct$ரூட் கனால் சிகிச்சை ஒப்புதல் படிவம்$ct$, $ct$பரிந்துரைக்கப்பட்ட பல்லுக்கு ரூட் கனால் சிகிச்சை (எண்டோடான்டிக் தெரபி) செய்ய நான் ஒப்புதல் அளிக்கிறேன்.

பின்வருவனவற்றை நான் புரிந்துகொண்டேன்:
- சிகிச்சையை முடிக்கப் பல முறை வர வேண்டியிருக்கலாம்
- லோக்கல் அனஸ்தீஷியா பயன்படுத்தப்படும்; வருகைகளுக்கு இடையே லேசான அசௌகரியம் இயல்பானது
- பல்லைப் பாதுகாக்க சிகிச்சைக்குப் பின் கேப் (கிரவுன்) பொருத்த அறிவுறுத்தப்படுகிறது
- அரிதாக பல் சிகிச்சைக்குப் பலனளிக்காமல் அதைப் பிடுங்க வேண்டியிருக்கலாம்
- சிகிச்சையின் போதும் பின்னரும் எக்ஸ்-ரே தேவை

எனது முழு மருத்துவ வரலாறு மற்றும் மருந்துகளைத் தெரிவித்துள்ளேன் என்று உறுதிப்படுத்துகிறேன்.$ct$, true, true, false, 'ta', 'rct'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'rct' and language = 'ta');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'surgery', $ct$வாய் அறுவை சிகிச்சை (ஓரல் சர்ஜரி) ஒப்புதல் படிவம்$ct$, $ct$எனது பல் மருத்துவர்/வாய் அறுவை சிகிச்சை நிபுணர் பரிந்துரைத்த வாய் அறுவை சிகிச்சைக்கு நான் ஒப்புதல் அளிக்கிறேன்.

பின்வருவனவற்றை நான் புரிந்துகொண்டேன்:
- இந்தச் சிகிச்சை லோக்கல்/ஜெனரல் அனஸ்தீஷியாவில் செய்யப்படும்
- அறுவை சிகிச்சைக்குப் பின் வீக்கம், கன்றிப்போதல் மற்றும் அசௌகரியம் எதிர்பார்க்கப்படும்
- அறுவை சிகிச்சைக்குப் பிந்தைய அறிவுரைகளைக் கண்டிப்பாகப் பின்பற்ற வேண்டும்
- தேவைக்கேற்ப ஆன்டிபயாடிக் மற்றும் வலி நிவாரணி மருந்துகள் கொடுக்கப்படும்
- மயக்க மருந்து (செடேஷன்) கொடுத்தால் வீட்டுக்குச் செல்ல ஒருவரை உடன் அழைத்து வர வேண்டும்

இரத்தத்தை மெலிதாக்கும் மருந்துகள் மற்றும் சப்ளிமென்ட்கள் உட்பட எனது அனைத்து மருந்துகளையும் தெரிவித்துள்ளேன்.$ct$, true, true, false, 'ta', 'surgery'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'surgery' and language = 'ta');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'anaesthesia', $ct$লোকাল অ্যানেস্থেসিয়া (অবশ করার ইনজেকশন) সম্মতিপত্র$ct$, $ct$আমার দাঁতের চিকিৎসার জন্য লোকাল অ্যানেস্থেসিয়া (অবশ করার ইনজেকশন) দেওয়ায় আমি সম্মতি দিচ্ছি।

আমি বুঝেছি যে:
- ইনজেকশনে অল্প সময়ের জন্য খোঁচা বা চাপ লাগতে পারে
- ইনজেকশনের পরে 2-4 ঘণ্টা অবশ ভাব থাকবে
- অবশ ভাব না কাটা পর্যন্ত গরম খাবার/পানীয় এড়িয়ে চলতে হবে
- কদাচিৎ ইনজেকশনের জায়গায় কালশিটে পড়তে পারে
- অবশ করার ওষুধে হওয়া প্রতিক্রিয়া সহ আমার সব অ্যালার্জি আমি জানিয়েছি

আমি নিশ্চিত করছি যে আমি গর্ভবতী নই এবং আগে কখনও লোকাল অ্যানেস্থেসিয়ায় আমার কোনো খারাপ প্রতিক্রিয়া হয়নি।$ct$, true, true, false, 'bn', 'anaesthesia'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'anaesthesia' and language = 'bn');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'extraction', $ct$দাঁত তোলার সম্মতিপত্র$ct$, $ct$নিচে স্বাক্ষরকারী আমি, আমার দন্ত চিকিৎসকের পরামর্শ অনুযায়ী দাঁত তোলায় সম্মতি দিচ্ছি।

আমি বুঝেছি যে:
- লোকাল অ্যানেস্থেসিয়া দেওয়া হবে, যাতে কিছু সময় অবশ ভাব থাকতে পারে
- দাঁত তোলার পরে রক্ত পড়া, ফোলা ও হালকা ব্যথা স্বাভাবিক
- দেওয়া অপারেশন-পরবর্তী সব নির্দেশ আমাকে মেনে চলতে হবে
- কদাচিৎ ড্রাই সকেট, সংক্রমণ বা স্নায়ুর সংবেদনশীলতা হতে পারে
- 24-48 ঘণ্টা ধূমপান, মদ্যপান ও শক্ত খাবার এড়িয়ে চলতে হবে

আমি নিশ্চিত করছি যে আমার সব অসুখ, অ্যালার্জি ও ওষুধের কথা জানিয়েছি।
আমাকে প্রশ্ন করার সুযোগ দেওয়া হয়েছে এবং সন্তোষজনক উত্তর পেয়েছি।$ct$, true, true, false, 'bn', 'extraction'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'extraction' and language = 'bn');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'implant', $ct$ডেন্টাল ইমপ্ল্যান্ট সম্মতিপত্র$ct$, $ct$আমার দন্ত চিকিৎসকের সঙ্গে আলোচনা অনুযায়ী ডেন্টাল ইমপ্ল্যান্ট বসানোয় আমি সম্মতি দিচ্ছি।

আমি বুঝেছি যে:
- ইমপ্ল্যান্ট বসানো লোকাল অ্যানেস্থেসিয়ায় করা একটি অস্ত্রোপচার
- চূড়ান্ত ক্রাউন বসানোর আগে 3-6 মাস সেরে ওঠার সময় দরকার
- ধূমপান ইমপ্ল্যান্ট সফল হওয়ার সম্ভাবনা অনেক কমিয়ে দেয়
- সাফল্য হাড়ের মান, মুখের পরিচ্ছন্নতা ও স্বাস্থ্যের ওপর নির্ভর করে
- অতিরিক্ত পদ্ধতি (বোন গ্রাফট, সাইনাস লিফট) লাগতে পারে
- কদাচিৎ ইমপ্ল্যান্ট ব্যর্থ হয়ে বদলাতে হতে পারে

আমি নিশ্চিত করছি যে আমার অনিয়ন্ত্রিত ডায়াবেটিস, রক্তের রোগ বা হাড়ের রোগ নেই।$ct$, true, true, false, 'bn', 'implant'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'implant' and language = 'bn');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'orthodontic', $ct$অর্থোডন্টিক চিকিৎসা (ব্রেস) সম্মতিপত্র$ct$, $ct$পরিকল্পনা অনুযায়ী অর্থোডন্টিক চিকিৎসায় (ব্রেস/অ্যালাইনার) আমি সম্মতি দিচ্ছি।

আমি বুঝেছি যে:
- চিকিৎসায় গড়ে 12-24 মাস লাগে
- প্রতি 4-6 সপ্তাহে নিয়মিত অ্যাডজাস্টমেন্টের জন্য আসা বাধ্যতামূলক
- চিকিৎসার সময় মুখের পরিচ্ছন্নতা খুব যত্ন করে বজায় রাখতে হবে
- প্রতিটি অ্যাডজাস্টমেন্টের পরে 2-3 দিন দাঁতে ব্যথা থাকতে পারে
- ফল ধরে রাখতে চিকিৎসার পরে রিটেনার পরতে হবে
- নির্দেশ না মানলে চিকিৎসার ফলাফলে প্রভাব পড়বে

আমি সব নির্ধারিত অ্যাপয়েন্টমেন্টে আসার অঙ্গীকার করছি।$ct$, true, true, false, 'bn', 'orthodontic'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'orthodontic' and language = 'bn');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'rct', $ct$রুট ক্যানাল চিকিৎসা সম্মতিপত্র$ct$, $ct$পরামর্শ দেওয়া দাঁতে রুট ক্যানাল চিকিৎসায় (এন্ডোডন্টিক থেরাপি) আমি সম্মতি দিচ্ছি।

আমি বুঝেছি যে:
- চিকিৎসা শেষ করতে কয়েকবার আসতে হতে পারে
- লোকাল অ্যানেস্থেসিয়া ব্যবহার করা হবে; দুই ভিজিটের মাঝে হালকা অস্বস্তি স্বাভাবিক
- দাঁত রক্ষা করতে চিকিৎসার পরে ক্যাপ (ক্রাউন) বসানোর পরামর্শ দেওয়া হয়
- কদাচিৎ দাঁত চিকিৎসায় সাড়া না দিলে তা তুলে ফেলতে হতে পারে
- চিকিৎসার সময় ও পরে এক্স-রে প্রয়োজন

আমি নিশ্চিত করছি যে আমার সম্পূর্ণ চিকিৎসার ইতিহাস ও ওষুধের কথা জানিয়েছি।$ct$, true, true, false, 'bn', 'rct'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'rct' and language = 'bn');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'surgery', $ct$মুখের অস্ত্রোপচার (ওরাল সার্জারি) সম্মতিপত্র$ct$, $ct$আমার দন্ত চিকিৎসক/ওরাল সার্জনের পরামর্শ দেওয়া মুখের অস্ত্রোপচারে আমি সম্মতি দিচ্ছি।

আমি বুঝেছি যে:
- পদ্ধতিটি লোকাল/জেনারেল অ্যানেস্থেসিয়ায় করা হবে
- অস্ত্রোপচারের পরে ফোলা, কালশিটে ও অস্বস্তি হওয়া প্রত্যাশিত
- অস্ত্রোপচার-পরবর্তী নির্দেশ কঠোরভাবে মেনে চলতে হবে
- প্রয়োজন অনুযায়ী অ্যান্টিবায়োটিক ও ব্যথার ওষুধ দেওয়া হবে
- সিডেশন (ঘুমের ওষুধ) দেওয়া হলে বাড়ি ফেরার জন্য একজন সঙ্গীর ব্যবস্থা আমাকে করতে হবে

রক্ত পাতলা করার ওষুধ ও সাপ্লিমেন্ট সহ আমার সব ওষুধের কথা আমি জানিয়েছি।$ct$, true, true, false, 'bn', 'surgery'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'surgery' and language = 'bn');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'anaesthesia', $ct$ਲੋਕਲ ਐਨਸਥੀਸੀਆ (ਸੁੰਨ ਕਰਨ ਵਾਲਾ ਟੀਕਾ) ਸਹਿਮਤੀ ਪੱਤਰ$ct$, $ct$ਆਪਣੇ ਦੰਦਾਂ ਦੇ ਇਲਾਜ ਲਈ ਲੋਕਲ ਐਨਸਥੀਸੀਆ (ਸੁੰਨ ਕਰਨ ਵਾਲਾ ਟੀਕਾ) ਦਿੱਤੇ ਜਾਣ ਲਈ ਮੈਂ ਸਹਿਮਤੀ ਦਿੰਦਾ/ਦਿੰਦੀ ਹਾਂ।

ਮੈਂ ਸਮਝਦਾ/ਸਮਝਦੀ ਹਾਂ ਕਿ:
- ਟੀਕੇ ਨਾਲ ਥੋੜ੍ਹੀ ਦੇਰ ਲਈ ਚੁਭਣ ਜਾਂ ਦਬਾਅ ਮਹਿਸੂਸ ਹੋ ਸਕਦਾ ਹੈ
- ਟੀਕੇ ਤੋਂ ਬਾਅਦ 2-4 ਘੰਟੇ ਤੱਕ ਸੁੰਨਪਨ ਰਹੇਗਾ
- ਸੁੰਨਪਨ ਖਤਮ ਹੋਣ ਤੱਕ ਗਰਮ ਚੀਜ਼ਾਂ ਖਾਣ-ਪੀਣ ਤੋਂ ਬਚਣਾ ਚਾਹੀਦਾ ਹੈ
- ਕਦੇ-ਕਦਾਈਂ ਟੀਕੇ ਵਾਲੀ ਥਾਂ 'ਤੇ ਨੀਲ ਪੈ ਸਕਦਾ ਹੈ
- ਸੁੰਨ ਕਰਨ ਵਾਲੀ ਦਵਾਈ ਦੇ ਕਿਸੇ ਪ੍ਰਤੀਕਰਮ ਸਮੇਤ ਮੈਂ ਆਪਣੀਆਂ ਸਾਰੀਆਂ ਐਲਰਜੀਆਂ ਦੱਸ ਦਿੱਤੀਆਂ ਹਨ

ਮੈਂ ਪੁਸ਼ਟੀ ਕਰਦਾ/ਕਰਦੀ ਹਾਂ ਕਿ ਮੈਂ ਗਰਭਵਤੀ ਨਹੀਂ ਹਾਂ ਅਤੇ ਮੈਨੂੰ ਪਹਿਲਾਂ ਕਦੇ ਲੋਕਲ ਐਨਸਥੀਸੀਆ ਨਾਲ ਕੋਈ ਮਾੜਾ ਪ੍ਰਤੀਕਰਮ ਨਹੀਂ ਹੋਇਆ।$ct$, true, true, false, 'pa', 'anaesthesia'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'anaesthesia' and language = 'pa');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'extraction', $ct$ਦੰਦ ਕਢਵਾਉਣ ਦਾ ਸਹਿਮਤੀ ਪੱਤਰ$ct$, $ct$ਹੇਠਾਂ ਦਸਤਖਤ ਕਰਨ ਵਾਲਾ/ਵਾਲੀ ਮੈਂ, ਆਪਣੇ ਦੰਦਾਂ ਦੇ ਡਾਕਟਰ ਦੀ ਸਲਾਹ ਅਨੁਸਾਰ ਦੰਦ/ਦੰਦਾਂ ਨੂੰ ਕਢਵਾਉਣ ਲਈ ਸਹਿਮਤੀ ਦਿੰਦਾ/ਦਿੰਦੀ ਹਾਂ।

ਮੈਂ ਸਮਝਦਾ/ਸਮਝਦੀ ਹਾਂ ਕਿ:
- ਲੋਕਲ ਐਨਸਥੀਸੀਆ ਦਿੱਤਾ ਜਾਵੇਗਾ, ਜਿਸ ਨਾਲ ਕੁਝ ਸਮੇਂ ਲਈ ਸੁੰਨਪਨ ਹੋ ਸਕਦਾ ਹੈ
- ਦੰਦ ਕੱਢਣ ਤੋਂ ਬਾਅਦ ਖੂਨ ਆਉਣਾ, ਸੋਜ ਅਤੇ ਹਲਕਾ ਦਰਦ ਆਮ ਗੱਲ ਹੈ
- ਮੈਨੂੰ ਦਿੱਤੀਆਂ ਗਈਆਂ ਅਪਰੇਸ਼ਨ ਤੋਂ ਬਾਅਦ ਦੀਆਂ ਸਾਰੀਆਂ ਹਦਾਇਤਾਂ ਦੀ ਪਾਲਣਾ ਕਰਨੀ ਪਵੇਗੀ
- ਕਦੇ-ਕਦਾਈਂ ਡਰਾਈ ਸਾਕੇਟ, ਇਨਫੈਕਸ਼ਨ ਜਾਂ ਨਸ ਵਿੱਚ ਸੰਵੇਦਨਸ਼ੀਲਤਾ ਹੋ ਸਕਦੀ ਹੈ
- 24-48 ਘੰਟੇ ਤੱਕ ਸਿਗਰਟਨੋਸ਼ੀ, ਸ਼ਰਾਬ ਅਤੇ ਸਖ਼ਤ ਭੋਜਨ ਤੋਂ ਬਚਣਾ ਚਾਹੀਦਾ ਹੈ

ਮੈਂ ਪੁਸ਼ਟੀ ਕਰਦਾ/ਕਰਦੀ ਹਾਂ ਕਿ ਮੈਂ ਆਪਣੀਆਂ ਸਾਰੀਆਂ ਬਿਮਾਰੀਆਂ, ਐਲਰਜੀਆਂ ਅਤੇ ਦਵਾਈਆਂ ਦੱਸ ਦਿੱਤੀਆਂ ਹਨ।
ਮੈਨੂੰ ਸਵਾਲ ਪੁੱਛਣ ਦਾ ਮੌਕਾ ਦਿੱਤਾ ਗਿਆ ਅਤੇ ਉਨ੍ਹਾਂ ਦੇ ਤਸੱਲੀਬਖ਼ਸ਼ ਜਵਾਬ ਮਿਲੇ ਹਨ।$ct$, true, true, false, 'pa', 'extraction'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'extraction' and language = 'pa');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'implant', $ct$ਡੈਂਟਲ ਇੰਪਲਾਂਟ ਸਹਿਮਤੀ ਪੱਤਰ$ct$, $ct$ਆਪਣੇ ਦੰਦਾਂ ਦੇ ਡਾਕਟਰ ਨਾਲ ਹੋਈ ਗੱਲਬਾਤ ਅਨੁਸਾਰ ਡੈਂਟਲ ਇੰਪਲਾਂਟ ਲਗਵਾਉਣ ਲਈ ਮੈਂ ਸਹਿਮਤੀ ਦਿੰਦਾ/ਦਿੰਦੀ ਹਾਂ।

ਮੈਂ ਸਮਝਦਾ/ਸਮਝਦੀ ਹਾਂ ਕਿ:
- ਇੰਪਲਾਂਟ ਲਗਾਉਣਾ ਲੋਕਲ ਐਨਸਥੀਸੀਆ ਵਿੱਚ ਕੀਤਾ ਜਾਣ ਵਾਲਾ ਅਪਰੇਸ਼ਨ ਹੈ
- ਆਖਰੀ ਕ੍ਰਾਊਨ ਲਗਾਉਣ ਤੋਂ ਪਹਿਲਾਂ 3-6 ਮਹੀਨੇ ਠੀਕ ਹੋਣ ਦਾ ਸਮਾਂ ਜ਼ਰੂਰੀ ਹੈ
- ਸਿਗਰਟਨੋਸ਼ੀ ਨਾਲ ਇੰਪਲਾਂਟ ਦੀ ਸਫਲਤਾ ਕਾਫ਼ੀ ਘੱਟ ਜਾਂਦੀ ਹੈ
- ਸਫਲਤਾ ਹੱਡੀ ਦੀ ਗੁਣਵੱਤਾ, ਮੂੰਹ ਦੀ ਸਫਾਈ ਅਤੇ ਸਿਹਤ 'ਤੇ ਨਿਰਭਰ ਕਰਦੀ ਹੈ
- ਵਾਧੂ ਪ੍ਰਕਿਰਿਆਵਾਂ (ਬੋਨ ਗ੍ਰਾਫਟ, ਸਾਈਨਸ ਲਿਫਟ) ਦੀ ਲੋੜ ਪੈ ਸਕਦੀ ਹੈ
- ਕਦੇ-ਕਦਾਈਂ ਇੰਪਲਾਂਟ ਫੇਲ੍ਹ ਹੋ ਕੇ ਬਦਲਣਾ ਪੈ ਸਕਦਾ ਹੈ

ਮੈਂ ਪੁਸ਼ਟੀ ਕਰਦਾ/ਕਰਦੀ ਹਾਂ ਕਿ ਮੈਨੂੰ ਬੇਕਾਬੂ ਸ਼ੂਗਰ, ਖੂਨ ਦੀ ਬਿਮਾਰੀ ਜਾਂ ਹੱਡੀਆਂ ਦੀ ਬਿਮਾਰੀ ਨਹੀਂ ਹੈ।$ct$, true, true, false, 'pa', 'implant'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'implant' and language = 'pa');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'orthodontic', $ct$ਆਰਥੋਡੌਂਟਿਕ ਇਲਾਜ (ਬ੍ਰੇਸਿਜ਼) ਸਹਿਮਤੀ ਪੱਤਰ$ct$, $ct$ਯੋਜਨਾ ਅਨੁਸਾਰ ਆਰਥੋਡੌਂਟਿਕ ਇਲਾਜ (ਬ੍ਰੇਸਿਜ਼/ਅਲਾਈਨਰ) ਲਈ ਮੈਂ ਸਹਿਮਤੀ ਦਿੰਦਾ/ਦਿੰਦੀ ਹਾਂ।

ਮੈਂ ਸਮਝਦਾ/ਸਮਝਦੀ ਹਾਂ ਕਿ:
- ਇਲਾਜ ਵਿੱਚ ਔਸਤਨ 12-24 ਮਹੀਨੇ ਲੱਗਦੇ ਹਨ
- ਹਰ 4-6 ਹਫ਼ਤਿਆਂ ਬਾਅਦ ਨਿਯਮਤ ਐਡਜਸਟਮੈਂਟ ਲਈ ਆਉਣਾ ਲਾਜ਼ਮੀ ਹੈ
- ਇਲਾਜ ਦੌਰਾਨ ਮੂੰਹ ਦੀ ਸਫਾਈ ਬਹੁਤ ਧਿਆਨ ਨਾਲ ਰੱਖਣੀ ਪਵੇਗੀ
- ਹਰ ਐਡਜਸਟਮੈਂਟ ਤੋਂ ਬਾਅਦ 2-3 ਦਿਨ ਦੰਦਾਂ ਵਿੱਚ ਦਰਦ ਹੋ ਸਕਦਾ ਹੈ
- ਨਤੀਜਾ ਬਣਾਈ ਰੱਖਣ ਲਈ ਇਲਾਜ ਤੋਂ ਬਾਅਦ ਰਿਟੇਨਰ ਪਾਉਣਾ ਜ਼ਰੂਰੀ ਹੈ
- ਹਦਾਇਤਾਂ ਦੀ ਪਾਲਣਾ ਨਾ ਕਰਨ ਨਾਲ ਇਲਾਜ ਦੇ ਨਤੀਜੇ 'ਤੇ ਅਸਰ ਪਵੇਗਾ

ਮੈਂ ਸਾਰੀਆਂ ਤੈਅ ਮੁਲਾਕਾਤਾਂ 'ਤੇ ਆਉਣ ਦਾ ਵਾਅਦਾ ਕਰਦਾ/ਕਰਦੀ ਹਾਂ।$ct$, true, true, false, 'pa', 'orthodontic'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'orthodontic' and language = 'pa');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'rct', $ct$ਰੂਟ ਕੈਨਾਲ ਇਲਾਜ ਸਹਿਮਤੀ ਪੱਤਰ$ct$, $ct$ਸੁਝਾਏ ਗਏ ਦੰਦ 'ਤੇ ਰੂਟ ਕੈਨਾਲ ਇਲਾਜ (ਐਂਡੋਡੌਂਟਿਕ ਥੈਰੇਪੀ) ਲਈ ਮੈਂ ਸਹਿਮਤੀ ਦਿੰਦਾ/ਦਿੰਦੀ ਹਾਂ।

ਮੈਂ ਸਮਝਦਾ/ਸਮਝਦੀ ਹਾਂ ਕਿ:
- ਇਲਾਜ ਪੂਰਾ ਕਰਨ ਲਈ ਕਈ ਵਾਰ ਆਉਣਾ ਪੈ ਸਕਦਾ ਹੈ
- ਲੋਕਲ ਐਨਸਥੀਸੀਆ ਵਰਤਿਆ ਜਾਵੇਗਾ; ਦੋ ਮੁਲਾਕਾਤਾਂ ਵਿਚਕਾਰ ਹਲਕੀ ਤਕਲੀਫ਼ ਆਮ ਹੈ
- ਦੰਦ ਦੀ ਸੁਰੱਖਿਆ ਲਈ ਇਲਾਜ ਤੋਂ ਬਾਅਦ ਕੈਪ (ਕ੍ਰਾਊਨ) ਲਗਵਾਉਣ ਦੀ ਸਲਾਹ ਦਿੱਤੀ ਜਾਂਦੀ ਹੈ
- ਕਦੇ-ਕਦਾਈਂ ਦੰਦ 'ਤੇ ਇਲਾਜ ਦਾ ਅਸਰ ਨਹੀਂ ਹੁੰਦਾ ਅਤੇ ਉਸਨੂੰ ਕਢਵਾਉਣਾ ਪੈ ਸਕਦਾ ਹੈ
- ਇਲਾਜ ਦੌਰਾਨ ਅਤੇ ਬਾਅਦ ਵਿੱਚ ਐਕਸ-ਰੇ ਜ਼ਰੂਰੀ ਹਨ

ਮੈਂ ਪੁਸ਼ਟੀ ਕਰਦਾ/ਕਰਦੀ ਹਾਂ ਕਿ ਮੈਂ ਆਪਣਾ ਪੂਰਾ ਮੈਡੀਕਲ ਇਤਿਹਾਸ ਅਤੇ ਦਵਾਈਆਂ ਦੱਸ ਦਿੱਤੀਆਂ ਹਨ।$ct$, true, true, false, 'pa', 'rct'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'rct' and language = 'pa');

insert into public.consent_templates (form_type, form_title, form_content, is_system, is_active, is_default, language, template_group)
select 'surgery', $ct$ਮੂੰਹ ਦੀ ਸਰਜਰੀ (ਓਰਲ ਸਰਜਰੀ) ਸਹਿਮਤੀ ਪੱਤਰ$ct$, $ct$ਆਪਣੇ ਦੰਦਾਂ ਦੇ ਡਾਕਟਰ/ਓਰਲ ਸਰਜਨ ਵੱਲੋਂ ਸੁਝਾਈ ਗਈ ਮੂੰਹ ਦੀ ਸਰਜਰੀ ਲਈ ਮੈਂ ਸਹਿਮਤੀ ਦਿੰਦਾ/ਦਿੰਦੀ ਹਾਂ।

ਮੈਂ ਸਮਝਦਾ/ਸਮਝਦੀ ਹਾਂ ਕਿ:
- ਇਹ ਪ੍ਰਕਿਰਿਆ ਲੋਕਲ/ਜਨਰਲ ਐਨਸਥੀਸੀਆ ਵਿੱਚ ਕੀਤੀ ਜਾਵੇਗੀ
- ਸਰਜਰੀ ਤੋਂ ਬਾਅਦ ਸੋਜ, ਨੀਲ ਪੈਣਾ ਅਤੇ ਤਕਲੀਫ਼ ਹੋਣੀ ਸੁਭਾਵਿਕ ਹੈ
- ਸਰਜਰੀ ਤੋਂ ਬਾਅਦ ਦੀਆਂ ਹਦਾਇਤਾਂ ਦੀ ਸਖ਼ਤੀ ਨਾਲ ਪਾਲਣਾ ਕਰਨੀ ਪਵੇਗੀ
- ਲੋੜ ਅਨੁਸਾਰ ਐਂਟੀਬਾਇਓਟਿਕ ਅਤੇ ਦਰਦ ਦੀਆਂ ਦਵਾਈਆਂ ਦਿੱਤੀਆਂ ਜਾਣਗੀਆਂ
- ਜੇ ਨੀਂਦ ਦੀ ਦਵਾਈ (ਸੈਡੇਸ਼ਨ) ਦਿੱਤੀ ਜਾਂਦੀ ਹੈ ਤਾਂ ਘਰ ਜਾਣ ਲਈ ਮੈਨੂੰ ਨਾਲ ਕਿਸੇ ਦਾ ਪ੍ਰਬੰਧ ਕਰਨਾ ਪਵੇਗਾ

ਮੈਂ ਖੂਨ ਪਤਲਾ ਕਰਨ ਵਾਲੀਆਂ ਦਵਾਈਆਂ ਅਤੇ ਸਪਲੀਮੈਂਟਾਂ ਸਮੇਤ ਆਪਣੀਆਂ ਸਾਰੀਆਂ ਦਵਾਈਆਂ ਦੱਸ ਦਿੱਤੀਆਂ ਹਨ।$ct$, true, true, false, 'pa', 'surgery'
where not exists (select 1 from public.consent_templates where is_system and template_group = 'surgery' and language = 'pa');

-- Check: should list 6 forms, each with en + 7 more languages.
select template_group, string_agg(language, ', ' order by language) as languages
from public.consent_templates where is_system and template_group in
  ('anaesthesia','extraction','implant','orthodontic','rct','surgery')
group by template_group order by template_group;
