import React, { useState } from "react";
import Sanscript from "sanscript";

const TrioTyping = () => {
  const [text, setText] = useState("");
  const [lang, setLang] = useState("en");

  const handleChange = (e) => {
    let value = e.target.value;

    // If English selected → no transliteration
    if (lang === "en") {
      setText(value);
      return;
    }

    // Convert only when space is typed
    if (value.endsWith(" ")) {
      const words = value.trim().split(" ");
      const lastWord = words.pop();

      const targetScript =
        lang === "hi" ? "devanagari" : "gujarati";

      const converted = Sanscript.t(
        lastWord,
        "itrans",
        targetScript
      );

      value =
        words.join(" ") +
        (words.length ? " " : "") +
        converted +
        " ";
    }

    setText(value);
  };

  return (
    <div style={{ padding: 20 }}>
      <h2>English / Hindi / Gujarati Typing</h2>

      {/* Language Selector */}
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value)}
        style={{
  width: "100%",
  fontSize: "18px",
  marginLeft: "450px",
  marginTop: "250px"
}}

      >
        <option value="en">English</option>
        <option value="hi">Hindi</option>
        <option value="gu">Gujarati</option>
      </select>

      <textarea
        rows="4"
        style={{
          width: "60%",
          fontSize: "18px",
          display: "block",
          margin: "20px auto"
        }}
        placeholder="Type here..."
        value={text}
        onChange={handleChange}
      />
    </div>
  );
};

export default TrioTyping;
