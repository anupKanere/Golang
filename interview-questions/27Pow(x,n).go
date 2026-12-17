package main

/*
Leetcode question no 50:
Implement pow(x,n) which calculates x raised to the power n i.e x^n
*/

func myPow(x float64, n int) float64 {

	power := int64(n)
	if power < 0 {
		power = -power
		x = 1 / x
	}

	result := 1.0

	for power > 0 {

		if power%2 == 1 {
			result *= x
		}

		x *= x
		power /= 2
	}

	return result
}
