import React, { useState } from "react";
import axios from "axios";
import {
  CreditCard,
  User,
  Phone,
  Calendar,
  DollarSign,
  Send,
  CheckCircle,
  AlertCircle,
  Loader
} from "lucide-react";

const UpiQrGenerator = () => {
  const [form, setForm] = useState({
    date: "",
    name: "",
    amount: "",
    mobile: ""
  });
  const [isLoading, setIsLoading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSendWhatsApp = async () => {
    const { date, name, amount, mobile } = form;
    
    // Validation
    if (!date || !name || !amount || !mobile) {
      alert("Please fill all fields!");
      return;
    }

    if (mobile.length < 10) {
      alert("Please enter a valid mobile number!");
      return;
    }

    setIsLoading(true);

    try {
      // Get UPI link from backend
      const res = await axios.post("https://queueless-payment.onrender.com/api/create-upi-link", {
  name,
  amount,
  date,
});


      const upiLink = res.data.upiLink;
      const message = `Hello ${name}! 👋\n\nYour billing date: ${date}\nAmount: ₹${amount}\n\nPlease pay using this UPI link:\n${upiLink}\n\nThank you! 🙏`;

      const url = `https://wa.me/${mobile}?text=${encodeURIComponent(message)}`;
      
      // Show success message
      setShowSuccess(true);
      setTimeout(() => {
        window.open(url, "_blank");
        setShowSuccess(false);
        // Reset form
        setForm({ date: "", name: "", amount: "", mobile: "" });
      }, 1500);
    } catch (err) {
      console.error(err);
      alert("Error generating UPI link! Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={{
      padding: '30px',
      background: '#f8f9fa',
      minHeight: '100vh',
      marginLeft: '280px',
      marginTop: '80px',
      fontFamily: 'Inter, sans-serif',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }}>
      <div style={{
        maxWidth: '600px',
        width: '100%'
      }}>
        {/* Header Card */}
        <div style={{
          background: 'white',
          padding: '32px',
          borderRadius: '16px',
          marginBottom: '24px',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
          border: '1px solid #f3f4f6',
          textAlign: 'center'
        }}>
          <div style={{
            width: '80px',
            height: '80px',
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 20px',
            boxShadow: 'none'
          }}>
            <CreditCard size={40} style={{ color: 'white' }} />
          </div>
          <h1 style={{
            fontSize: '1.75rem',
            fontWeight: '700',
            color: '#1f2937',
            margin: '0 0 8px 0'
          }}>Payment Link Generator</h1>
          <p style={{
            fontSize: '0.95rem',
            color: '#6b7280',
            margin: 0
          }}>Send UPI payment links directly via WhatsApp</p>
        </div>

        {/* Success Message */}
        {showSuccess && (
          <div style={{
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            color: 'white',
            padding: '16px 20px',
            borderRadius: '12px',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            animation: 'slideDown 0.3s ease',
            boxShadow: 'none'
          }}>
            <CheckCircle size={24} />
            <span style={{ fontWeight: '600', fontSize: '0.95rem' }}>
              Payment link generated successfully! Opening WhatsApp...
            </span>
          </div>
        )}

        {/* Form Card */}
        <div style={{
          background: 'white',
          padding: '32px',
          borderRadius: '16px',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
          border: '1px solid #f3f4f6'
        }}>
          <form onSubmit={(e) => { e.preventDefault(); handleSendWhatsApp(); }}>
            {/* Patient Name */}
            <div style={{ marginBottom: '24px' }}>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.9rem',
                fontWeight: '600',
                color: '#374151',
                marginBottom: '8px'
              }}>
                <User size={16} style={{ color: '#667eea' }} />
                Patient Name
              </label>
              <input
                name="name"
                type="text"
                placeholder="Enter patient name"
                value={form.name}
                onChange={handleChange}
                style={{
                  width: '100%',
                  padding: '14px 16px',
                  border: '2px solid #e5e7eb',
                  borderRadius: '10px',
                  fontSize: '0.95rem',
                  fontFamily: 'Inter, sans-serif',
                  transition: 'all 0.3s ease',
                  background: '#f9fafb'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#667eea';
                  e.target.style.background = 'white';
                  e.target.style.boxShadow = '0 0 0 4px rgba(102, 126, 234, 0.1)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = '#e5e7eb';
                  e.target.style.background = '#f9fafb';
                  e.target.style.boxShadow = 'none';
                }}
                required
              />
            </div>

            {/* Amount */}
            <div style={{ marginBottom: '24px' }}>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.9rem',
                fontWeight: '600',
                color: '#374151',
                marginBottom: '8px'
              }}>
                <DollarSign size={16} style={{ color: '#667eea' }} />
                Amount (₹)
              </label>
              <input
                name="amount"
                type="number"
                placeholder="Enter amount"
                value={form.amount}
                onChange={handleChange}
                style={{
                  width: '100%',
                  padding: '14px 16px',
                  border: '2px solid #e5e7eb',
                  borderRadius: '10px',
                  fontSize: '0.95rem',
                  fontFamily: 'Inter, sans-serif',
                  transition: 'all 0.3s ease',
                  background: '#f9fafb'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#667eea';
                  e.target.style.background = 'white';
                  e.target.style.boxShadow = '0 0 0 4px rgba(102, 126, 234, 0.1)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = '#e5e7eb';
                  e.target.style.background = '#f9fafb';
                  e.target.style.boxShadow = 'none';
                }}
                required
              />
            </div>

            {/* Date */}
            <div style={{ marginBottom: '24px' }}>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.9rem',
                fontWeight: '600',
                color: '#374151',
                marginBottom: '8px'
              }}>
                <Calendar size={16} style={{ color: '#667eea' }} />
                Billing Date
              </label>
              <input
                name="date"
                type="date"
                value={form.date}
                onChange={handleChange}
                style={{
                  width: '100%',
                  padding: '14px 16px',
                  border: '2px solid #e5e7eb',
                  borderRadius: '10px',
                  fontSize: '0.95rem',
                  fontFamily: 'Inter, sans-serif',
                  transition: 'all 0.3s ease',
                  background: '#f9fafb'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#667eea';
                  e.target.style.background = 'white';
                  e.target.style.boxShadow = '0 0 0 4px rgba(102, 126, 234, 0.1)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = '#e5e7eb';
                  e.target.style.background = '#f9fafb';
                  e.target.style.boxShadow = 'none';
                }}
                required
              />
            </div>

            {/* Mobile Number */}
            <div style={{ marginBottom: '24px' }}>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.9rem',
                fontWeight: '600',
                color: '#374151',
                marginBottom: '8px'
              }}>
                <Phone size={16} style={{ color: '#667eea' }} />
                WhatsApp Number
              </label>
              <input
                name="mobile"
                type="tel"
                placeholder="e.g., 919876543210"
                value={form.mobile}
                onChange={handleChange}
                style={{
                  width: '100%',
                  padding: '14px 16px',
                  border: '2px solid #e5e7eb',
                  borderRadius: '10px',
                  fontSize: '0.95rem',
                  fontFamily: 'Inter, sans-serif',
                  transition: 'all 0.3s ease',
                  background: '#f9fafb'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#667eea';
                  e.target.style.background = 'white';
                  e.target.style.boxShadow = '0 0 0 4px rgba(102, 126, 234, 0.1)';
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = '#e5e7eb';
                  e.target.style.background = '#f9fafb';
                  e.target.style.boxShadow = 'none';
                }}
                required
              />
              <p style={{
                fontSize: '0.8rem',
                color: '#6b7280',
                margin: '8px 0 0 0',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}>
                <AlertCircle size={14} />
                Include country code (e.g., 91 for India)
              </p>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              style={{
                width: '100%',
                padding: '16px',
                background: isLoading 
                  ? '#9ca3af' 
                  : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: 'white',
                border: 'none',
                borderRadius: '12px',
                fontSize: '1rem',
                fontWeight: '600',
                cursor: isLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                transition: 'all 0.3s ease',
                boxShadow: isLoading 
                  ? 'none' 
                  : '0 4px 12px rgba(16, 185, 129, 0.3)'
              }}
              onMouseEnter={(e) => {
                if (!isLoading) {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.boxShadow = '0 6px 20px rgba(16, 185, 129, 0.4)';
                }
              }}
              onMouseLeave={(e) => {
                if (!isLoading) {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(16, 185, 129, 0.3)';
                }
              }}
            >
              {isLoading ? (
                <>
                  <Loader size={20} style={{ animation: 'spin 1s linear infinite' }} />
                  Generating Link...
                </>
              ) : (
                <>
                  <Send size={20} />
                  Send Payment Link via WhatsApp
                </>
              )}
            </button>
          </form>
        </div>

        {/* Info Card */}
        <div style={{
          background: '#eff6ff',
          padding: '20px',
          borderRadius: '12px',
          marginTop: '24px',
          border: '1px solid #bfdbfe'
        }}>
          <div style={{
            display: 'flex',
            gap: '12px',
            alignItems: 'start'
          }}>
            <AlertCircle size={20} style={{ color: '#3b82f6', flexShrink: 0, marginTop: '2px' }} />
            <div>
              <h4 style={{
                margin: '0 0 8px 0',
                fontSize: '0.95rem',
                fontWeight: '600',
                color: '#1e40af'
              }}>How it works</h4>
              <ul style={{
                margin: 0,
                paddingLeft: '20px',
                fontSize: '0.85rem',
                color: '#1e40af',
                lineHeight: '1.6'
              }}>
                <li>Enter patient details and billing amount</li>
                <li>A secure UPI payment link will be generated</li>
                <li>The link will be sent via WhatsApp automatically</li>
                <li>Patient can pay instantly using any UPI app</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        
        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateY(-20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        
        input::-webkit-outer-spin-button,
        input::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        
        input[type=number] {
          -moz-appearance: textfield;
        }
      `}</style>
    </div>
  );
};

export default UpiQrGenerator;