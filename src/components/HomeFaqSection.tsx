import { ChevronDown } from 'lucide-react';

type FaqItem = {
  question: string;
  answer: string;
};

const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'What is RUDRA AI DEVELOPER?',
    answer:
      'RUDRA AI DEVELOPER एक ऑनलाइन AI Developer और Hindi AI Coding Assistant प्लेटफॉर्म है। इसकी मदद से आप एक ही कार्यक्षेत्र में वेबसाइट, वेब ऐप और कोड बना सकते हैं, कोडिंग एरर ठीक कर सकते हैं, Live Preview देख सकते हैं और अपने प्रोजेक्ट Cloud में सुरक्षित सेव रख सकते हैं।',
  },
  {
    question: 'How can I create a website using AI?',
    answer:
      'Login या नया अकाउंट बनाने के बाद AI Studio में Create Website या AI Auto Developer खोलें। अपनी वेबसाइट का विचार सरल हिंदी या English में लिखें — यह AI Website Builder आपके लिए रेस्पॉन्सिव HTML, CSS और JavaScript प्रोजेक्ट तैयार कर देगा।',
  },
  {
    question: 'Can I generate apps using AI?',
    answer:
      'हाँ। इसमें मौजूद AI App Builder (Create App और AI Auto Developer) से आप कैलकुलेटर, फॉर्म, टूल्स और अन्य इंटरैक्टिव वेब ऐप तैयार कर सकते हैं। जरूरत होने पर आप निर्देश देकर उसी प्रोजेक्ट को आगे अपडेट भी कर सकते हैं।',
  },
  {
    question: 'How does the AI Code Generator work?',
    answer:
      'आप AI Studio में अपना निर्देश लिखते हैं, जिसे सुरक्षित सर्वर-साइड Gemini AI के ज़रिए प्रोसेस किया जाता है। AI Code Generator आपके लिए पूरा कोड या अलग-अलग HTML, CSS और JS फाइलें बनाता है, जिन्हें आप Copy या ZIP/HTML के रूप में डाउनलोड कर सकते हैं।',
  },
  {
    question: 'Can RUDRA AI DEVELOPER fix coding errors?',
    answer:
      'हाँ। AI Bug Fixer और AI Code Editor में आप अपना मौजूदा कोड और समस्या बताकर सुधारित कोड प्राप्त कर सकते हैं। AI Auto Developer में Live Preview के दौरान कोई त्रुटि दिखने पर उसे ठीक करने का विकल्प भी मौजूद है।',
  },
  {
    question: 'Does it support Hindi voice commands?',
    answer:
      'हाँ। यह Hindi AI Coding Assistant हिंदी Voice Command को सपोर्ट करता है। Chrome या Edge जैसे समर्थित ब्राउज़र में माइक्रोफ़ोन की अनुमति देकर आप बोलकर अपना वेबसाइट या कोड निर्देश दे सकते हैं।',
  },
  {
    question: 'Can I preview generated websites?',
    answer:
      'हाँ। तैयार की गई वेबसाइट और वेब ऐप को आप सीधे Live Preview में Desktop और Mobile दोनों व्यू में जाँच सकते हैं। मल्टी-फाइल प्रोजेक्ट की CSS और JavaScript फाइलें भी प्रीव्यू में स्वतः जुड़ जाती हैं।',
  },
  {
    question: 'Is RUDRA AI DEVELOPER available online?',
    answer:
      'हाँ। RUDRA AI DEVELOPER सीधे वेब ब्राउज़र में rudra-ai-developer.ai.studio पर ऑनलाइन उपलब्ध है। Firebase Authentication से लॉग-इन करके आप मोबाइल और डेस्कटॉप दोनों से अपने प्रोजेक्ट एक्सेस कर सकते हैं।',
  },
];

export default function HomeFaqSection() {
  return (
    <section
      id="faq-section"
      aria-labelledby="faq-heading"
      className="rounded-2xl border border-slate-800 bg-[#0f1624] p-6 sm:p-8"
    >
      <div className="max-w-3xl">
        <h2
          id="faq-heading"
          className="text-xl sm:text-2xl font-bold text-slate-50 leading-snug"
        >
          अक्सर पूछे जाने वाले सवाल (FAQ)
        </h2>
        <p className="mt-2 text-sm sm:text-base text-slate-400 leading-relaxed">
          RUDRA AI DEVELOPER, इसके AI Website Builder, AI App Builder, AI Code Generator और Voice Command से जुड़े सामान्य सवालों के जवाब।
        </p>
      </div>

      <div className="mt-6 space-y-3">
        {FAQ_ITEMS.map((item, idx) => (
          <details
            key={item.question}
            open={idx === 0}
            className="group rounded-xl border border-slate-800 bg-[#0b111d] open:border-slate-700 transition-colors"
          >
            <summary className="flex items-center justify-between gap-4 px-4 sm:px-5 py-4 cursor-pointer list-none select-none min-h-[52px] [&::-webkit-details-marker]:hidden">
              <h3 className="text-sm sm:text-base font-semibold text-slate-100 leading-snug">
                {item.question}
              </h3>
              <ChevronDown
                className="w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-slate-800/70">
              <p className="text-sm text-slate-300 leading-relaxed">
                {item.answer}
              </p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
