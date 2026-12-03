import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ROUTES } from "../routes";

export default function NotFound() {
  return (
    <div className="container-x py-24 text-center">
      <Helmet><title>Page not found | Mana Current</title><meta name="robots" content="noindex" /></Helmet>
      <p className="eyebrow">404</p>
      <h1 className="h1 mt-2">This page doesn't exist</h1>
      <p className="lead mt-3">The calculator you're looking for may have moved.</p>
      <Link to={ROUTES.bill} className="btn-primary mt-8">Go to the bill calculator</Link>
    </div>
  );
}
