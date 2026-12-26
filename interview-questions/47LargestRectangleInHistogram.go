package main

/*
Leetcode question no 84. Largest Rectangle in Histogram
*/

func largestRectangleArea(heights []int) int {

	n := len(heights)

	rightSmaller := make([]int, n)
	leftSmaller := make([]int, n)
	stack := make([]int, 0)

	res := 0

	// calculate right smaller
	for i := n - 1; i >= 0; i-- {
		// pop the stack if the top element is val is higher that the height
		for len(stack) > 0 && heights[stack[len(stack)-1]] >= heights[i] {
			stack = stack[:len(stack)-1]
		}

		// if stack is empty add right[i] = n else top of the stack
		if len(stack) == 0 {
			rightSmaller[i] = n
		} else {
			rightSmaller[i] = stack[len(stack)-1]
		}

		// push i to stack
		stack = append(stack, i)
	}

	stack = stack[0:0]

	// calculate left smaller
	for i := 0; i < n; i++ {
		// pop the stack if the top element is val is higher that the height
		for len(stack) > 0 && heights[stack[len(stack)-1]] >= heights[i] {
			stack = stack[:len(stack)-1]
		}

		// if stack is empty add right[i] = n else top of the stack
		if len(stack) == 0 {
			leftSmaller[i] = -1
		} else {
			leftSmaller[i] = stack[len(stack)-1]
		}

		// push i to stack
		stack = append(stack, i)
	}

	// Calculate maximum area
	for i := 0; i < n; i++ {
		width := rightSmaller[i] - leftSmaller[i] - 1
		currArea := heights[i] * width
		res = max(res, currArea)
	}

	return res
}
