package main

/*
Leetcode question no 240. Search a 2D Matrix II
*/

func searchMatrix2(matrix [][]int, target int) bool {

	m := len(matrix)
	n := len(matrix[0])
	r := 0
	c := n - 1

	for r < m && c > 0 {
		if target == matrix[r][c] {
			return true
		} else if target < matrix[r][c] {
			c--
		} else {
			r++
		}
	}

	return false
}
