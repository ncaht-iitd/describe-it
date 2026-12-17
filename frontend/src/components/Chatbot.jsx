import { useState, useEffect, useRef } from 'react';
import { MessageCircle, Send, Mic, X } from 'lucide-react';
import PropTypes from 'prop-types';
import { askMore } from '../api/config';
import { BrailleThinkingIcon } from './Motion';

// Language configuration
const LANGUAGES = {
  'en-US': { label: 'English', nativeName: 'English' },
  'hi-IN': { label: 'Hindi', nativeName: 'हिन्दी' }
  // Add more languages as needed, following the format:
  // 'language-code': { label: 'Display Name in English', nativeName: 'Native Name' }
  // Examples:
  // 'es-ES': { label: 'Spanish', nativeName: 'Español' },
  // 'fr-FR': { label: 'French', nativeName: 'Français' },
  // 'de-DE': { label: 'German', nativeName: 'Deutsch' },
};

const Chatbot = ({ figNo, imageData }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [userInput, setUserInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState('en-US');
  
  // Use useRef to maintain reference throughout component lifecycle
  const recognitionRef = useRef(null);

  // Check if we have valid image data for chat
  const hasValidData = imageData && imageData.subject && imageData.standard && imageData.chapter;

  // Initialize or reset speech recognition when language changes
  useEffect(() => {
    setupSpeechRecognition();
    
    // Clean up function
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (error) {
          // Ignore errors when stopping recognition that wasn't started
        }
      }
    };
  }, [selectedLanguage]); // Re-initialize when language changes

  const setupSpeechRecognition = () => {
    // Check if speech recognition is available
    if ('webkitSpeechRecognition' in window) {
      // Stop existing instance if any
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (error) {
          // Ignore errors
        }
      }
      
      // Initialize speech recognition with the selected language
      recognitionRef.current = new window.webkitSpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = selectedLanguage;
      
      // Setup event handlers
      recognitionRef.current.onstart = () => {
        setIsListening(true);
      };
      
      recognitionRef.current.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        setUserInput(transcript);
      };
      
      recognitionRef.current.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
      };
      
      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    } else {
      console.warn('Speech recognition is not supported in this browser.');
    }
  };

  const startListening = () => {
    try {
      if (recognitionRef.current) {
        // If already listening, stop it first
        if (isListening) {
          recognitionRef.current.stop();
        } else {
          recognitionRef.current.start();
        }
      } else {
        console.warn("Speech recognition not available");
      }
    } catch (error) {
      console.error("Error with speech recognition:", error);
    }
  };

  const changeLanguage = (langCode) => setSelectedLanguage(langCode);

  const toggleRef = useRef(null);
  const inputRef = useRef(null);
  const close = () => { setIsOpen(false); setTimeout(() => toggleRef.current?.focus(), 0); };
  // Put the cursor in the question box when the panel opens
  useEffect(() => { if (isOpen) inputRef.current?.focus(); }, [isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!userInput.trim() || !hasValidData) return;
    
    const userMessage = userInput;
    setUserInput('');
    setMessages((prev) => [...prev, { 
        type: 'user', 
        content: userMessage, 
        language: selectedLanguage 
    }]);
    
    setIsLoading(true);
    
    try {
        const response = await askMore(
            figNo || imageData?.image_name || 'unknown',
            userMessage,
            selectedLanguage,
            {
                subject: imageData.subject,
                standard: imageData.standard,
                chapter: imageData.chapter?.name,
                identifier_type: figNo ? 'figure' : 'image'
            }
        );
        
        if (response) {
            const botMessage = response.response || response.error || 'No proper response received';
            setMessages((prev) => [...prev, { 
                type: 'bot', 
                content: botMessage, 
                language: response.language || 'en-US' 
            }]);
        } else {
            throw new Error('Empty response received');
        }
    } catch (error) {
        console.error('Chat error details:', error);
        setMessages((prev) => [...prev, { 
            type: 'bot', 
            content: error.response?.data?.error || 'Sorry, I encountered an error. Please try again.', 
            language: 'en-US' 
        }]);
    } finally {
        setIsLoading(false);
    }
  };

  const langLabel = LANGUAGES[selectedLanguage]?.label || 'English';

  return (
    <div className="fixed bottom-4 right-4 z-40 print:hidden">
      {!isOpen ? (
        <button
          ref={toggleRef}
          type="button"
          onClick={() => setIsOpen(true)}
          className="chat-fab inline-flex items-center gap-2 min-h-[52px] px-5 rounded-full bg-accent text-on-accent font-bold text-label shadow-lg hover:bg-accent-hover transition-colors duration-150"
        >
          <MessageCircle className="w-6 h-6" aria-hidden="true" />
          Ask about this diagram
        </button>
      ) : (
        <section
          aria-label="Ask about this diagram"
          onKeyDown={(e) => { if (e.key === 'Escape') close(); }}
          className="chat-panel card shadow-2xl w-[min(24rem,calc(100vw-2rem))] h-[min(34rem,calc(100vh-6rem))] flex flex-col overflow-hidden"
        >
          <header className="flex items-center justify-between gap-2 px-4 py-3 border-b border-theme border-line">
            <h2 className="text-h3">Ask about this diagram</h2>
            <button type="button" onClick={close} className="inline-flex items-center justify-center w-11 h-11 rounded-control hover:bg-accent-tint" aria-label="Close">
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </header>

          <div role="group" aria-label="Language" className="flex gap-2 px-4 pt-3">
            {Object.entries(LANGUAGES).map(([code, { label, nativeName }]) => (
              <button
                key={code}
                type="button"
                aria-pressed={selectedLanguage === code}
                onClick={() => changeLanguage(code)}
                lang={code}
                className={`chip min-h-[36px] px-3 text-small font-bold ${selectedLanguage === code ? 'bg-accent-tint border-accent text-accent' : 'hover:border-accent'}`}
              >
                {selectedLanguage === code && <span aria-hidden="true">✓</span>} {label === nativeName ? label : `${label} · ${nativeName}`}
              </button>
            ))}
          </div>

          <div aria-live="polite" className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <p className="text-small text-muted">
                Ask anything about this diagram, for example “What does the arrow show?” You can type or use the microphone.
              </p>
            )}
            {messages.map((message, index) => (
              <div key={index} className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}>
                <p
                  lang={message.language}
                  className={`chat-bubble max-w-[85%] px-3 py-2 rounded-card whitespace-pre-line ${
                    message.type === 'user' ? 'bg-accent text-on-accent rounded-br-sm' : 'bg-accent-tint text-ink rounded-bl-sm'
                  }`}
                >
                  <span className="sr-only">{message.type === 'user' ? 'You: ' : 'Answer: '}</span>
                  {message.content}
                </p>
              </div>
            ))}
            {isLoading && (
              <div className="flex items-center gap-2 text-small text-muted">
                <BrailleThinkingIcon size={28} /> Thinking…
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="p-3 border-t border-theme border-line">
            <label htmlFor="chat-input" className="sr-only">Your question in {langLabel}</label>
            <div className="flex gap-2">
              <input
                ref={inputRef}
                id="chat-input"
                type="text"
                value={userInput}
                onChange={(e) => setUserInput(e.target.value)}
                placeholder={hasValidData ? `Ask in ${langLabel}…` : 'Loading the diagram…'}
                className="field min-h-[44px] flex-1 min-w-0 text-small"
                disabled={isLoading || !hasValidData}
              />
              {recognitionRef.current && (
                <button
                  type="button"
                  onClick={startListening}
                  aria-pressed={isListening}
                  className={`inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-control border-2 ${isListening ? 'border-[var(--error)] text-error' : 'border-control hover:border-accent'}`}
                  disabled={isLoading || !hasValidData}
                  aria-label={isListening ? 'Stop listening' : `Speak your question in ${langLabel}`}
                >
                  <Mic className={`w-5 h-5 ${isListening ? 'animate-pulse' : ''}`} aria-hidden="true" />
                </button>
              )}
              <button
                type="submit"
                className="inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-control bg-accent text-on-accent hover:bg-accent-hover disabled:opacity-50"
                disabled={isLoading || !userInput.trim() || !hasValidData}
                aria-label="Send question"
              >
                <Send className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
};

Chatbot.propTypes = {
  figNo: PropTypes.string,
  description: PropTypes.string,
  imageData: PropTypes.object,
};

export default Chatbot;