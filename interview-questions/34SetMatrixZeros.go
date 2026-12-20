package main

import "fmt"

/*
Leetcode Question no 73.Set Matrix Zeros
*/

func setMatrixZeros(matrix [][]int) {

	if len(matrix) == 0 || len(matrix[0]) == 0 {
		return
	}

	rows := len(matrix)
	cols := len(matrix[0])

	firstRowZero := false
	firstColZero := false

	// Step 1: Check whether first row contains zero
	for i := 0; i < cols; i++ {
		if matrix[0][i] == 0 {
			firstRowZero = true
			break
		}
	}

	// Step 2: Check whether first column contains zero
	for i := 0; i < rows; i++ {
		if matrix[i][0] == 0 {
			firstColZero = true
		}
	}

	// Step 3: Mark rows and columns using first row/column
	for i := 1; i < rows; i++ {
		for j := 1; j < cols; j++ {
			if matrix[i][j] == 0 {
				matrix[i][0] = 0
				matrix[0][j] = 0
			}
		}
	}

	// Step 4: Set inner matrix elements to zero
	for i := 1; i < rows; i++ {
		for j := 1; j < cols; j++ {
			if matrix[i][0] == 0 || matrix[0][j] == 0 {
				matrix[i][j] = 0
			}
		}
	}

	// Step 5: Set first row to zero if required
	if firstRowZero {
		for i := 0; i < cols; i++ {
			matrix[0][i] = 0
		}
	}

	// Step 6: Set first column to zero if required
	if firstColZero {
		for i := 0; i < rows; i++ {
			matrix[i][0] = 0
		}
	}

	fmt.Println(matrix)
}
