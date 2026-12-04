/** Сумма прописью для печатных форм (тенге и тиын) */
const ONES_M = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять']
const ONES_F = ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять']
const TEENS = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать']
const TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто']
const HUNDREDS = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот']
const SCALES: [one: string, few: string, many: string, feminine: boolean][] = [
  ['', '', '', false],
  ['тысяча', 'тысячи', 'тысяч', true],
  ['миллион', 'миллиона', 'миллионов', false],
  ['миллиард', 'миллиарда', 'миллиардов', false],
]

const pluralForm = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}

function triad(n: number, feminine: boolean) {
  const words: string[] = []
  words.push(HUNDREDS[Math.floor(n / 100)])
  const rest = n % 100
  if (rest >= 10 && rest < 20) words.push(TEENS[rest - 10])
  else {
    words.push(TENS[Math.floor(rest / 10)])
    words.push((feminine ? ONES_F : ONES_M)[rest % 10])
  }
  return words.filter(Boolean).join(' ')
}

export function numberToWords(value: number) {
  let n = Math.floor(Math.abs(value))
  if (n === 0) return 'ноль'
  const parts: string[] = []
  let scale = 0
  while (n > 0 && scale < SCALES.length) {
    const t = n % 1000
    if (t) {
      const [one, few, many, fem] = SCALES[scale]
      const w = triad(t, fem)
      parts.unshift(scale ? `${w} ${pluralForm(t, one, few, many)}` : w)
    }
    n = Math.floor(n / 1000)
    scale++
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

export function amountInWords(amount: number) {
  const whole = Math.floor(amount)
  const tiyn = Math.round((amount - whole) * 100)
  const words = numberToWords(whole)
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} тенге ${String(tiyn).padStart(2, '0')} тиын`
}
