'use client';
import { useState, useEffect, useMemo } from 'react';
import { Connection, PublicKey, Keypair } from '@solana/web3.js';
import { encodeURL, createQR } from '@solana/pay';
import BigNumber from 'bignumber.js';
import { createClient } from '@supabase/supabase-js';

// --- CONFIGURATION ---
const RPC_ENDPOINT = 'https://mainnet.helius-rpc.com/?api-key=929180f5-c861-41c5-9a34-1ddac8b43fd5'; 

const WALLET_POOL = [
  'AHLM5Hd2Sn5DBdSc1DfVwBmvfF6A2cW1qHZr6VP5qStU',
  'FmtgqGgWRQe5un1BiqUYu8C64c82wHo9HKDtdemfrD7D',
  'N15VSFdpNF4FUScrE8oc6LEKxdSsG2kfCdQ6SLD7cMe',
  '5czquArjE2137pbZV25tRtVCS34PFqFdTgZmvXvtdrgG',
  '9aFCiGiVuBbfhXxkseLpctnoa57Jm7SN4EYYigvemnMA'
];

const PRICE_SOL = new BigNumber(0.1); 

// Initialize Supabase
const supabase = createClient(
  'https://vpqfgyxtpjdrlkhurrog.supabase.co',
  'sb_publishable_9R3fSIqaYjkFZnjC17dI0Q_mzoD_RXO'
);

export default function StickerShop() {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({ name: '', address: '', city: '', zip: '', state: '' });
  const [reference, setReference] = useState<PublicKey | null>(null);
  const [qrCode, setQrCode] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [assignedWallet, setAssignedWallet] = useState<string>('');
  const [timeLeft, setTimeLeft] = useState(300);
  const [isExpired, setIsExpired] = useState(false);

  const connection = useMemo(() => {
     const url = RPC_ENDPOINT.includes('PASTE') ? 'https://api.mainnet-beta.solana.com' : RPC_ENDPOINT;
     return new Connection(url, 'confirmed');
  }, []);

  const playHover = () => { try { new Audio('/hover.mp3').play().catch(()=>{}); } catch (e) {} };
  const playClick = () => { try { new Audio('/click.mp3').play().catch(()=>{}); } catch (e) {} };

  const handleInputChange = (e: any) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const generatePayment = async () => {
    const randomWallet = WALLET_POOL[Math.floor(Math.random() * WALLET_POOL.length)];
    setAssignedWallet(randomWallet);
    setTimeLeft(300); 
    setIsExpired(false);
    const orderReference = new Keypair().publicKey;
    setReference(orderReference);
    return { randomWallet, orderReference };
  };

  const submitShipping = async (e: any) => {
    e.preventDefault();
    playClick();
    setLoading(true);

    const { randomWallet, orderReference } = await generatePayment();

    const { error } = await supabase.from('Orders').insert({
      name: formData.name,
      address: formData.address,
      city: formData.city,
      state: formData.state,
      zip: formData.zip,
      reference: orderReference.toString(),
      status: 'pending'
    });

    if (error) {
      alert('ERROR DETAILS: ' + error.message); 
      setLoading(false);
      return;
    }

    const recipient = new PublicKey(randomWallet);
    const url = encodeURL({
      recipient,
      amount: PRICE_SOL,
      reference: orderReference,
      label: 'My Sticker Shop',
      message: 'Sticker Pack 12+3',
    });

    const qr = createQR(url, 512, 'white', 'black');
    const qrBlob = await qr.getRawData('png');
    if (qrBlob) {
        const reader = new FileReader();
        reader.onload = (event) => setQrCode(event.target?.result as string);
        reader.readAsDataURL(qrBlob);
    }
    setLoading(false);
    setStep(2);
  };

  const refreshPayment = async () => {
    playClick();
    setLoading(true);
    const { randomWallet, orderReference } = await generatePayment();
    await supabase.from('Orders').update({ reference: orderReference.toString() }).eq('name', formData.name);

    const recipient = new PublicKey(randomWallet);
    const url = encodeURL({ recipient, amount: PRICE_SOL, reference: orderReference, label: 'My Sticker Shop', message: 'Sticker Pack 12+3' });

    const qr = createQR(url, 512, 'white', 'black');
    const qrBlob = await qr.getRawData('png');
    if (qrBlob) {
        const reader = new FileReader();
        reader.onload = (event) => setQrCode(event.target?.result as string);
        reader.readAsDataURL(qrBlob);
    }
    setLoading(false);
    setStep(2);
  };

  useEffect(() => {
    if (step !== 2 || isExpired) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) { setIsExpired(true); clearInterval(timer); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [step, isExpired]);

  useEffect(() => {
    if (step !== 2 || isExpired || !assignedWallet) return; 
    const checkPayment = async () => {
      try {
        const walletKey = new PublicKey(assignedWallet);
        const signatures = await connection.getSignaturesForAddress(walletKey, { limit: 10 });
        for (const sig of signatures) {
           const txTime = sig.blockTime || 0;
           const currentTime = Math.floor(Date.now() / 1000);
           if (currentTime - txTime < 60) {
               if (reference) { await supabase.from('Orders').update({ status: 'paid' }).eq('reference', reference.toString()); }
               setStep(3); return; 
           }
        }
      } catch (e) { console.error("Checking payment...", e); }
    };
    const interval = setInterval(checkPayment, 3000); 
    return () => clearInterval(interval);
  }, [step, reference, connection, assignedWallet, isExpired]);

  // 🤡 SILLY "NEO-BRUTALIST" STYLES 🤡
  const inputStyle = "w-full bg-white border-2 border-black p-3 text-black placeholder-gray-500 focus:bg-yellow-100 focus:outline-none focus:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-all font-bold rounded-lg text-sm";

  return (
    // 🌈 Selection color updated to your green
    <div 
        className="min-h-screen text-black flex flex-col items-center justify-center p-4 font-sans selection:bg-[#398755] selection:text-white"
        style={{ 
            backgroundImage: "url('/bg.jpg')", 
            backgroundSize: 'cover', 
            backgroundPosition: 'center', 
            backgroundAttachment: 'fixed'
        }}
    >
      
      {/* 📦 THE SILLY BOX 📦 */}
      <div className="w-full max-w-md bg-white border-4 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] rounded-2xl p-8 relative rotate-1 hover:rotate-0 transition-transform duration-300">

          {/* Floating Badge */}
          <div className="absolute -top-6 -right-6 bg-yellow-300 border-4 border-black px-4 py-2 rotate-12 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] rounded-full">
            <span className="font-black text-xl">0.1 SOL</span>
          </div>

          <h1 className="text-4xl font-black mb-2 text-black text-center tracking-tighter uppercase transform -skew-x-6">
            $Legend<br/>
            {/* 🟢 REPLACED TEXT COLOR */}
            <span className="text-[#398755]">Stickers</span>
          </h1>
          
          <div className="bg-blue-100 border-2 border-black p-2 rounded-lg mb-6 text-center transform -rotate-1">
             <span className="font-bold text-xs uppercase">US Shipping Only • 1-5 Days 📦</span>
          </div>

          {/* STEP 1: SHIPPING FORM */}
          {step === 1 && (
            <form onSubmit={submitShipping} className="space-y-3">
              
              <div>
                  {/* 🟢 REPLACED BG COLOR (Added text-white for contrast) */}
                  <label className="text-xs font-black uppercase ml-1 bg-[#398755] text-white px-2 py-0.5 border border-black rounded-md">Who are you?</label>
                  <input required placeholder="Full Name / Anon" name="name" onMouseEnter={playHover} onChange={handleInputChange} 
                         className={`${inputStyle} mt-1`} />
              </div>

              <div>
                  <label className="text-xs font-black uppercase ml-1 bg-green-200 px-2 py-0.5 border border-black rounded-md">Where it goin'?</label>
                  <input required placeholder="Street Address" name="address" onMouseEnter={playHover} onChange={handleInputChange} 
                         className={`${inputStyle} mt-1`} />
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                  <input required name="city" placeholder="City" onMouseEnter={playHover} onChange={handleInputChange} className={inputStyle} />
                  <input required name="state" placeholder="State" onMouseEnter={playHover} onChange={handleInputChange} className={inputStyle} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                  <input required name="zip" placeholder="Zip Code" onMouseEnter={playHover} onChange={handleInputChange} className={inputStyle} />
                  <input disabled value="USA Only 🇺🇸" className="w-full bg-gray-200 border-2 border-black p-3 text-center text-gray-400 font-bold rounded-lg cursor-not-allowed border-dashed" />
              </div>

              <div className="bg-yellow-50 border-2 border-black border-dashed p-3 rounded-lg text-center mt-4">
                  <p className="text-xs font-bold">👀 Privacy Tip: Use a P.O. Box & Burner Wallet!</p>
              </div>

              {/* 🟢 REPLACED BUTTON COLOR */}
              <button disabled={loading} type="submit" onMouseEnter={playHover} 
                  className="w-full bg-[#398755] text-white py-4 mt-2 font-black uppercase text-xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition-all rounded-xl">
                {loading ? 'Thinking...' : '👉 Pay Now 👈'}
              </button>
            </form>
          )}

          {/* STEP 2: PAYMENT SCREEN */}
          {step === 2 && (
            <div className="text-center relative mt-2">
              <div className="bg-gray-100 border-4 border-black p-4 mb-4 rounded-xl shadow-inner">
                  <div className="flex justify-between items-center mb-4">
                      <p className="text-sm font-black uppercase">Scan This 👇</p>
                      <div className={`text-sm font-black px-3 py-1 border-2 border-black rounded-full ${timeLeft < 60 ? 'bg-red-400 text-white animate-pulse' : 'bg-green-400 text-black'}`}>
                          {formatTime(timeLeft)}
                      </div>
                  </div>

                  <div className="relative inline-block">
                      {qrCode && (
                          <img src={qrCode} alt="QR" className={`relative border-4 border-black rounded-lg w-full max-w-[250px] mx-auto ${isExpired ? 'opacity-20 grayscale' : ''}`} />
                      )}
                      
                      {isExpired && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                              <p className="text-red-600 text-lg font-black uppercase mb-2 bg-white px-2 border border-black rotate-3">Too Slow!</p>
                              <button onClick={refreshPayment} onMouseEnter={playHover} className="bg-blue-400 border-2 border-black text-white text-sm px-4 py-2 font-bold uppercase hover:bg-blue-500 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">Try Again</button>
                          </div>
                      )}
                  </div>
              </div>
              
              {!isExpired && (
                  <div className="mb-6 bg-black text-white p-2 rounded-lg -rotate-1">
                    <p className="text-xs font-bold uppercase">
                        Sending to: <span className="text-yellow-400 font-mono text-sm">{assignedWallet.slice(-4)}</span>
                    </p>
                  </div>
              )}

              <button onClick={() => { playClick(); setStep(1); }} onMouseEnter={playHover} className="text-sm font-bold hover:text-red-500 uppercase border-b-4 border-black hover:border-red-500 transition-all pb-1">
                  Wait, Go Back!
              </button>
              
              <div className="mt-4">
                 <a href="https://discord.com/users/286959819187945474" target="_blank" className="text-[10px] text-gray-400 hover:text-blue-500 underline">Need Help?</a>
              </div>
            </div>
          )}

          {/* STEP 3: CONFIRMATION SCREEN */}
          {step === 3 && (
            <div className="text-center py-10">
              <div className="w-24 h-24 bg-green-400 border-4 border-black text-white flex items-center justify-center mx-auto mb-6 text-5xl rounded-full shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] animate-bounce">
                😎
              </div>
              <h2 className="text-3xl font-black text-black mb-2 uppercase italic transform -skew-x-12">Got It!</h2>
              <div className="text-sm text-black mb-8 bg-yellow-100 p-6 rounded-xl border-4 border-black border-dashed rotate-1">
                  <p className="mb-1 font-bold uppercase text-xs">For:</p>
                  <p className="text-xl font-black mb-4">{formData.name}</p>
                  <p className="mb-1 font-bold uppercase text-xs">Shipping To:</p>
                  <p className="text-xl font-black">{formData.city}, {formData.state}</p>
              </div>
              {/* 🟢 REPLACED BUTTON COLOR */}
              <button onClick={() => { playClick(); window.location.reload(); }} onMouseEnter={playHover} className="bg-[#398755] text-white px-8 py-4 font-black uppercase border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] rounded-xl">
                  Buy More?
              </button>
            </div>
          )}
      </div>
    </div>
  );
}