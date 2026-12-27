// Shown while a page's code chunk downloads (React.lazy in App.js) —
// usually a split second, and only the first time that page is opened.
// A slim top progress bar plus a faint skeleton of the page, so the
// switch reads as "loading" rather than a blank flash. `bare` drops the
// sidebar/navbar offset for full-screen pages like Login.
const PageLoader = ({ bare = false }) => (
  <div className={`page-loader${bare ? " page-loader--bare" : ""}`} role="status" aria-label="Loading page">
    <div className="page-loader__bar" />
    {!bare && (
      <div className="page-loader__body">
        <div className="skeleton skeleton--title" />
        <div className="skeleton skeleton--text" />
        <div className="skeleton skeleton--card" />
      </div>
    )}
  </div>
);

export default PageLoader;
