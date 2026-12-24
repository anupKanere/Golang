package main

/*
Leetcode question no 54.Spiral Matrix
*/

func spiralOrder(matrix [][]int) []int {

	if len(matrix) == 0 || len(matrix[0]) == 0 {
		return []int{}
	}

	sRow := 0
	eRow := len(matrix) - 1
	sCol := 0
	eCol := len(matrix[0]) - 1
	res := make([]int, 0)

	for sRow <= eRow && sCol <= eCol {

		// print top
		for j := sCol; j <= eCol; j++ {
			res = append(res, matrix[sRow][j])
		}

		// print right
		for i := sRow + 1; i <= eRow; i++ {
			res = append(res, matrix[i][eCol])
		}

		// print bottom
		for j := eCol - 1; j >= sCol; j-- {
			if sRow == eRow {
				break
			}
			res = append(res, matrix[eRow][j])
		}

		// print left
		for i := eRow - 1; i >= sRow+1; i-- {
			if sCol == eCol {
				break
			}
			res = append(res, matrix[i][sCol])
		}

		sRow++
		eRow--
		sCol++
		eCol--
	}

	return res

}
