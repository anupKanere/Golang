package main

/*
Leetcode question no 74: Search in a 2D matrix

Input:
	matrix = [[1,3,5,7],[10,11,16,20],[23,30,34,60]],
	target = 3

Output:
	true

*/

func searchMatrix(matrix [][]int, target int) bool {

	rows := len(matrix)
	columns := len(matrix[0])

	//find the correct row using BS
	start := 0
	end := rows - 1

	for start <= end {
		mid := start + (end-start)/2
		if target <= matrix[mid][columns-1] && target >= matrix[mid][0] {
			// found the correct row => Perform the BS on the row
			return searchInRow(matrix, target, mid)
		} else if target < matrix[mid][0] {
			end = mid - 1
		} else {
			start = mid + 1
		}
	}

	return false

}

func searchInRow(mat [][]int, target int, row int) bool {

	start := 0
	end := len(mat[row]) - 1

	for start <= end {
		mid := start + (end-start)/2

		if target == mat[row][mid] {
			return true
		} else if target > mat[row][mid] {
			start = mid + 1
		} else {
			end = mid - 1
		}
	}
	return false
}
