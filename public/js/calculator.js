/**
 * MedOrbits - Advanced Calculator
 * Scientific, financial, and medical calculators
 */

class Calculator {
  /**
   * Basic arithmetic operations
   */
  static add(...numbers) {
    return numbers.reduce((a, b) => a + b, 0);
  }

  static subtract(a, b) {
    return a - b;
  }

  static multiply(...numbers) {
    return numbers.reduce((a, b) => a * b, 1);
  }

  static divide(a, b) {
    if (b === 0) throw new Error('Division by zero');
    return a / b;
  }

  static modulo(a, b) {
    return a % b;
  }

  static power(base, exponent) {
    return Math.pow(base, exponent);
  }

  static squareRoot(n) {
    if (n < 0) throw new Error('Cannot calculate square root of negative number');
    return Math.sqrt(n);
  }

  /**
   * Scientific functions
   */
  static sine(degrees) {
    return Math.sin((degrees * Math.PI) / 180);
  }

  static cosine(degrees) {
    return Math.cos((degrees * Math.PI) / 180);
  }

  static tangent(degrees) {
    return Math.tan((degrees * Math.PI) / 180);
  }

  static factorial(n) {
    if (n < 0) throw new Error('Factorial not defined for negative numbers');
    if (n === 0 || n === 1) return 1;
    let result = 1;
    for (let i = 2; i <= n; i++) {
      result *= i;
    }
    return result;
  }

  static logarithm(n, base = Math.E) {
    if (n <= 0) throw new Error('Logarithm undefined for non-positive numbers');
    return Math.log(n) / Math.log(base);
  }

  static naturalLog(n) {
    return Math.log(n);
  }

  static commonLog(n) {
    return Math.log10(n);
  }

  /**
   * Statistical functions
   */
  static mean(...numbers) {
    if (numbers.length === 0) return 0;
    return this.add(...numbers) / numbers.length;
  }

  static median(numbers) {
    const sorted = [...numbers].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  static mode(numbers) {
    const frequency = {};
    numbers.forEach(n => {
      frequency[n] = (frequency[n] || 0) + 1;
    });
    return Object.keys(frequency).reduce((a, b) =>
      frequency[a] > frequency[b] ? a : b
    );
  }

  static standardDeviation(numbers) {
    const mean = this.mean(...numbers);
    const squaredDifferences = numbers.map(n => Math.pow(n - mean, 2));
    const variance = this.mean(...squaredDifferences);
    return Math.sqrt(variance);
  }

  static variance(numbers) {
    const mean = this.mean(...numbers);
    const squaredDifferences = numbers.map(n => Math.pow(n - mean, 2));
    return this.mean(...squaredDifferences);
  }

  /**
   * Financial calculations
   */
  static simpleInterest(principal, rate, time) {
    return (principal * rate * time) / 100;
  }

  static compoundInterest(principal, rate, time, frequency = 1) {
    return principal * Math.pow(1 + rate / (100 * frequency), frequency * time);
  }

  static emi(principal, rate, time) {
    const monthlyRate = rate / 100 / 12;
    const months = time * 12;
    return (principal * monthlyRate * Math.pow(1 + monthlyRate, months)) /
           (Math.pow(1 + monthlyRate, months) - 1);
  }

  static futureValue(presentValue, rate, time) {
    return presentValue * Math.pow(1 + rate / 100, time);
  }

  static presentValue(futureValue, rate, time) {
    return futureValue / Math.pow(1 + rate / 100, time);
  }

  static investmentReturn(initialInvestment, finalValue) {
    return ((finalValue - initialInvestment) / initialInvestment) * 100;
  }

  /**
   * Medical calculations
   */
  static bmi(weightKg, heightCm) {
    const heightM = heightCm / 100;
    return weightKg / (heightM * heightM);
  }

  static bmr(weight, height, age, gender) {
    if (gender.toLowerCase() === 'male') {
      return 88.362 + (13.397 * weight) + (4.799 * height) - (5.677 * age);
    } else {
      return 447.593 + (9.247 * weight) + (3.098 * height) - (4.330 * age);
    }
  }

  static tdee(bmr, activityLevel) {
    const levels = {
      sedentary: 1.2,
      light: 1.375,
      moderate: 1.55,
      active: 1.725,
      veryactive: 1.9
    };
    return bmr * (levels[activityLevel.toLowerCase()] || 1.5);
  }

  static idealBodyWeight(height, gender) {
    const heightInches = height * 0.3937;
    if (gender.toLowerCase() === 'male') {
      return (50 + 2.3 * (heightInches - 60)) * 2.205;
    } else {
      return (45.5 + 2.3 * (heightInches - 60)) * 2.205;
    }
  }

  static bsa(heightCm, weightKg) {
    // Mosteller formula
    return Math.sqrt((heightCm * weightKg) / 3600);
  }

  static dosage(concentration, volume, requiredDose) {
    return (requiredDose * volume) / concentration;
  }

  /**
   * Conversion utilities
   */
  static celsiusToFahrenheit(celsius) {
    return (celsius * 9/5) + 32;
  }

  static fahrenheitToCelsius(fahrenheit) {
    return (fahrenheit - 32) * 5/9;
  }

  static kgToLbs(kg) {
    return kg * 2.20462;
  }

  static lbsToKg(lbs) {
    return lbs / 2.20462;
  }

  static cmToInches(cm) {
    return cm / 2.54;
  }

  static inchesToCm(inches) {
    return inches * 2.54;
  }

  static mlToOz(ml) {
    return ml * 0.033814;
  }

  static ozToMl(oz) {
    return oz / 0.033814;
  }

  /**
   * Percentage calculations
   */
  static percentage(value, total) {
    return (value / total) * 100;
  }

  static percentageOf(percentage, total) {
    return (percentage / 100) * total;
  }

  static percentageIncrease(original, new_value) {
    return ((new_value - original) / original) * 100;
  }

  static percentageDecrease(original, new_value) {
    return ((original - new_value) / original) * 100;
  }

  static discountedPrice(originalPrice, discountPercent) {
    return originalPrice * (1 - discountPercent / 100);
  }

  static markupPrice(costPrice, markupPercent) {
    return costPrice * (1 + markupPercent / 100);
  }

  /**
   * Age and date calculations
   */
  static calculateAge(birthDate) {
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }

    return age;
  }

  static daysBetween(date1, date2) {
    const oneDay = 24 * 60 * 60 * 1000;
    return Math.round(Math.abs((date1 - date2) / oneDay));
  }

  /**
   * Expression evaluator (safe)
   */
  static evaluateExpression(expression) {
    try {
      // Only allow safe mathematical operations
      const allowedChars = /^[\d+\-*/().sin()cos()tan()sqrt()factorial()\s]+$/;
      if (!allowedChars.test(expression)) {
        throw new Error('Invalid expression');
      }

      // Replace function names with Math equivalents
      let sanitized = expression
        .replace(/sin\(/g, 'Math.sin(')
        .replace(/cos\(/g, 'Math.cos(')
        .replace(/tan\(/g, 'Math.tan(')
        .replace(/sqrt\(/g, 'Math.sqrt(')
        .replace(/factorial\(/g, 'this.factorial(');

      return Function('"use strict"; return (' + sanitized + ')')();
    } catch (error) {
      throw new Error('Invalid mathematical expression');
    }
  }
}

window.Calculator = Calculator;
