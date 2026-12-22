package main

import (
	"fmt"
	"strconv"
)

/*
Leetcode question no 443. String compression
*/

func compres1s(chars []byte) int {

	read := 0
	write := 0

	for read < len(chars) {
		currChar := chars[read]
		count := 0
		for read < len(chars) && currChar == chars[read] {
			count++
			read++
		}

		chars[write] = currChar
		write++

		if count > 1 {
			strCount := strconv.Itoa(count)

			for i := 0; i < len(strCount); i++ {
				chars[write] = strCount[i]
				write++
			}
		}
	}
	fmt.Println("Chars - ", string(chars))
	return write
}

func compress(chars []byte) int {

	write := 0
	read := 0

	for read < len(chars) {

		currChar := chars[read]
		count := 0

		// Count consecutive occurrences
		for read < len(chars) && chars[read] == currChar {
			read++
			count++
		}

		// Write the character
		chars[write] = currChar
		write++

		// Write count only when greater than 1
		if count > 1 {

			countStr := strconv.Itoa(count)

			for i := 0; i < len(countStr); i++ {
				chars[write] = countStr[i]
				write++
			}
		}
	}

	fmt.Println(string(chars))
	return write
}
