using System.Globalization;
using System.Text;

namespace Dekovino.Billing.Application.Invoices.Pdf;

/// <summary>Rupee amounts the Indian way: 1,23,456.78 and "Rupees One Lakh Twenty-Three Thousand ... Only".</summary>
internal static class IndianAmounts
{
    private static readonly string[] Ones =
    [
        string.Empty, "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen",
        "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
    ];

    private static readonly string[] Tens = [string.Empty, string.Empty, "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

    /// <summary>Two decimals with lakh/crore grouping, e.g. 1234567.5 → 12,34,567.50.</summary>
    public static string Format(decimal amount)
    {
        var negative = amount < 0;
        var text = Math.Abs(decimal.Round(amount, 2, MidpointRounding.AwayFromZero)).ToString("0.00", CultureInfo.InvariantCulture);
        var whole = text[..^3];
        var grouped = new StringBuilder();
        if (whole.Length > 3)
        {
            var head = whole[..^3];
            for (var i = 0; i < head.Length; i++)
            {
                if (i > 0 && (head.Length - i) % 2 == 0)
                {
                    grouped.Append(',');
                }

                grouped.Append(head[i]);
            }

            grouped.Append(',').Append(whole[^3..]);
        }
        else
        {
            grouped.Append(whole);
        }

        return (negative ? "-" : string.Empty) + grouped + text[^3..];
    }

    /// <summary>"Rupees Eight Thousand One Hundred and Fifty Paise Only".</summary>
    public static string InWords(decimal amount)
    {
        var rounded = Math.Abs(decimal.Round(amount, 2, MidpointRounding.AwayFromZero));
        var rupees = (long)decimal.Truncate(rounded);
        var paise = (int)((rounded - rupees) * 100);
        var words = new StringBuilder("Rupees ").Append(rupees == 0 ? "Zero" : Words(rupees));
        if (paise > 0)
        {
            words.Append(" and ").Append(Words(paise)).Append(" Paise");
        }

        return words.Append(" Only").ToString();
    }

    private static string Words(long number)
    {
        var parts = new List<string>();
        void Add(long value, string unit)
        {
            if (value > 0)
            {
                parts.Add(BelowHundred(value) + (unit.Length > 0 ? " " + unit : string.Empty));
            }
        }

        var crore = number / 10_000_000;
        if (crore > 0)
        {
            // Above 99 crore the crore part is itself read out in words (e.g. "One Hundred Crore").
            parts.Add(Words(crore) + " Crore");
        }

        Add(number / 100_000 % 100, "Lakh");
        Add(number / 1000 % 100, "Thousand");
        Add(number / 100 % 10, "Hundred");
        Add(number % 100, string.Empty);
        return string.Join(' ', parts);
    }

    private static string BelowHundred(long value) => value switch
    {
        < 20 => Ones[value],
        _ => Tens[value / 10] + (value % 10 > 0 ? "-" + Ones[value % 10] : string.Empty),
    };
}
