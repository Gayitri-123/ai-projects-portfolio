import type { CategoryId } from '@/models/types';

/**
 * Local, rule-based category suggestion from the merchant name and receipt
 * text. A suggestion only — the user confirms or changes it.
 */
const RULES: [RegExp, CategoryId][] = [
  [/\b(d-?mart|big\s?basket|zepto|blinkit|instamart|jiomart|more\s+supermarket|reliance\s+fresh|nature'?s\s+basket|spencer'?s|star\s+bazaar|grocer\w*|supermarket|kirana|provision)\b/i, 'groceries'],
  [/\b(swiggy|zomato|restaurant|cafe|caf[eé]|coffee|starbucks|chai|bakery|domino'?s|pizza|kfc|mcdonald'?s|burger|biryani|dhaba|kitchen|eatery|food\s?court)\b/i, 'food'],
  [/\b(uber|ola|rapido|petrol|diesel|fuel|indian\s?oil|iocl|bharat\s?petroleum|bpcl|hpcl|hindustan\s?petroleum|shell|metro\s?rail|parking|fastag|toll)\b/i, 'transport'],
  [/\b(apollo|medplus|pharmacy|pharma|chemist|medical|hospital|clinic|diagnostic|lab\b|netmeds|1mg|pharmeasy)\b/i, 'health'],
  [/\b(pvr|inox|cinepolis|bookmyshow|cinema|multiplex|gaming|bowling)\b/i, 'entertainment'],
  [/\b(netflix|spotify|prime\s?video|hotstar|youtube\s?premium|icloud|subscription)\b/i, 'subscriptions'],
  [/\b(airtel|jio|vodafone|vi\b|bsnl|electricity|bescom|tata\s?power|act\s?fibernet|broadband|water\s?bill|gas\s?bill|indane|hp\s?gas)\b/i, 'utilities'],
  [/\b(irctc|makemytrip|goibibo|indigo|air\s?india|vistara|spicejet|akasa|hotel|resort|oyo|airbnb|redbus)\b/i, 'travel'],
  [/\b(udemy|coursera|school|college|tuition|book\s?store|books?|stationery|crossword)\b/i, 'education'],
  [/\b(amazon|flipkart|myntra|ajio|nykaa|decathlon|croma|reliance\s?digital|trends|lifestyle|westside|pantaloons|h\s?&\s?m|zara|ikea|mall|store)\b/i, 'shopping'],
];

export interface CategorySuggestion {
  categoryId: CategoryId;
  /** The keyword that triggered it, shown to the user. */
  matched: string | null;
}

export function suggestCategory(merchant: string | null, text = ''): CategorySuggestion {
  // The merchant name is the strongest signal; fall back to the rest of the text.
  for (const source of [merchant ?? '', text]) {
    for (const [re, id] of RULES) {
      const m = source.match(re);
      if (m) return { categoryId: id, matched: m[0] };
    }
  }
  return { categoryId: 'other_expense', matched: null };
}
