/**
 * GST state codes (the first two digits of a GSTIN), the invoice's place of supply. Mirrors
 * the API's GstStates: within the seller's state CGST + SGST apply, otherwise IGST.
 */
export const GST_STATES: readonly { code: string; name: string }[] = [
  ["01", "Jammu and Kashmir"], ["02", "Himachal Pradesh"], ["03", "Punjab"], ["04", "Chandigarh"], ["05", "Uttarakhand"], ["06", "Haryana"],
  ["07", "Delhi"], ["08", "Rajasthan"], ["09", "Uttar Pradesh"], ["10", "Bihar"], ["11", "Sikkim"], ["12", "Arunachal Pradesh"], ["13", "Nagaland"],
  ["14", "Manipur"], ["15", "Mizoram"], ["16", "Tripura"], ["17", "Meghalaya"], ["18", "Assam"], ["19", "West Bengal"], ["20", "Jharkhand"],
  ["21", "Odisha"], ["22", "Chhattisgarh"], ["23", "Madhya Pradesh"], ["24", "Gujarat"], ["26", "Dadra and Nagar Haveli and Daman and Diu"],
  ["27", "Maharashtra"], ["29", "Karnataka"], ["30", "Goa"], ["31", "Lakshadweep"], ["32", "Kerala"], ["33", "Tamil Nadu"], ["34", "Puducherry"],
  ["35", "Andaman and Nicobar Islands"], ["36", "Telangana"], ["37", "Andhra Pradesh"], ["38", "Ladakh"], ["97", "Other Territory"],
].map(([code, name]) => ({ code: code!, name: name! }))

const prefixes: [string, string][] = [
  ["160", "04"], ["194", "38"], ["246", "05"], ["248", "05"], ["249", "05"], ["262", "05"], ["263", "05"], ["3625", "26"], ["3962", "26"],
  ["403", "30"], ["605", "34"], ["6825", "31"], ["737", "11"], ["744", "35"], ["790", "12"], ["791", "12"], ["792", "12"], ["793", "17"],
  ["794", "17"], ["795", "14"], ["796", "15"], ["797", "13"], ["798", "13"], ["799", "16"], ["814", "20"], ["815", "20"], ["816", "20"],
]
const circles: Record<string, string> = {
  11: "07", 12: "06", 13: "06", 14: "03", 15: "03", 16: "03", 17: "02", 18: "01", 19: "01", 20: "09", 21: "09", 22: "09", 23: "09", 24: "09",
  25: "09", 26: "09", 27: "09", 28: "09", 30: "08", 31: "08", 32: "08", 33: "08", 34: "08", 36: "24", 37: "24", 38: "24", 39: "24", 40: "27",
  41: "27", 42: "27", 43: "27", 44: "27", 45: "23", 46: "23", 47: "23", 48: "23", 49: "22", 50: "36", 51: "37", 52: "37", 53: "37", 56: "29",
  57: "29", 58: "29", 59: "29", 60: "33", 61: "33", 62: "33", 63: "33", 64: "33", 67: "32", 68: "32", 69: "32", 70: "19", 71: "19", 72: "19",
  73: "19", 74: "19", 75: "21", 76: "21", 77: "21", 78: "18", 80: "10", 81: "10", 82: "10", 83: "20", 84: "10", 85: "10",
}

/** The state's name for a code, or undefined. */
export const gstStateName = (code: string | null | undefined) => GST_STATES.find(s => s.code === code)?.name

/** A state's code from its name ("gujarat" → "24"), or undefined. */
export const gstStateCode = (name: string | null | undefined) =>
  name ? GST_STATES.find(s => s.name.toLowerCase() === name.trim().toLowerCase())?.code : undefined

/** A best guess of a pincode's state (postal circles mostly follow states); the customer can change it. */
export function guessGstState(pincode: string | null | undefined): string | undefined {
  const digits = (pincode ?? "").trim()
  if (!/^[1-9][0-9]{5}$/.test(digits)) return undefined
  const match = [...prefixes].sort((a, b) => b[0].length - a[0].length).find(([prefix]) => digits.startsWith(prefix))
  return match ? match[1] : circles[digits.slice(0, 2)]
}
